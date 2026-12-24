/**
 * Map of the Heavens — Seamless Physical Print & Custom Heavyweight Tee Checkout Studio
 * =====================================================================================
 * Wires directly into `#print-studio-overlay` & mobile actions:
 *   - Tab 1: Archival Sky Plate (Prodigi v4 Fine Art / Cotton Rag / Metallic Gold Foil / Framed)
 *   - Tab 2: 4×4 Arcane Magic Square & Birth-Sky Heavyweight Cotton Tee (Comfort Colors 1717 6.1oz
 *            or Shaka Wear SHMHSS 7.5oz — Front 4×4 Magic Square + Live Birth Sky plate on back)
 *   - Syncs pricing & SKUs with `output/launch-command/merch_catalog.json` when accessible,
 *     with embedded locked catalog fallback for static production builds.
 *   - Captures the user's live Birth Sky plate via `engine.capturePosterDataUrl()` and initiates
 *     Stripe Checkout + Apple Pay via `/api/prints?action=checkout` (Apple Guideline 3.1.3(e)
 *     compliant, preserving mandatory live physical-order owner review hold!).
 */

import { HEAVENS_PRICING, isNativeCapacitor, isNativeIOS, resolvePrintsApiUrl } from "./entitlements.js";
import {
  collectHeavensAttribution,
  trackHeavensCheckout,
  trackHeavensEvent,
  trackHeavensViewOrder,
} from "./analytics.js";
import {
  COUPONS,
  DEFAULT_SKY_VEIL,
  FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
  HEAVENS_POSTER,
  HEAVENS_POSTER_SIZES,
  HEAVENS_TAROT,
  HEAVENS_TAROT_EDITIONS,
  HEAVENS_TEE,
  HEAVENS_TEE_BLANKS,
  SUB_49_US_SHIPPING_CENTS,
  TEE_COLOR_SWATCHES,
  getPosterFrameColors,
} from "../../../prints/catalog-ssot.mjs";
import {
  buildCheckoutArtworkBundle,
  buildUnifiedMerchModel,
  getPosterUploadDimensions,
  MAX_CHECKOUT_PAYLOAD_BYTES,
  renderTeeBackArtworkCanvas,
  trimCapturedPlateSafe,
} from "../../../prints/merch-engine.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import { ACTION_TYPES } from "./state-bus.js";

const ZODIAC_GLYPHS = Object.freeze({
  Aries: "\u2648", Taurus: "\u2649", Gemini: "\u264A", Cancer: "\u264B",
  Leo: "\u264C", Virgo: "\u264D", Libra: "\u264E", Scorpio: "\u264F",
  Sagittarius: "\u2650", Capricorn: "\u2651", Aquarius: "\u2652", Pisces: "\u2653",
});

function asMonochromeGlyph(g) {
  return g ? String(g).replace(/\uFE0F/g, "").replace(/([\u2600-\u27BF])/g, "$1\uFE0E") : "";
}

function buildDrawerMerchModel(ctx, overrideSunSign = null) {
  const birthChart = ctx?.natalChart || null;
  const presetId = ctx?.preset || "ASA_SMITH_1850";
  const model = buildUnifiedMerchModel({
    birthChart,
    skyState: ctx?.skyState || null,
    skyMode: ctx?.skyMode || "birth",
    dateStr: ctx?.birthDate || "",
    timeStr: ctx?.birthTime || "12:00",
    useExactTime: !ctx?.timeUnknown && Boolean(ctx?.birthTime),
    timeUnknown: Boolean(ctx?.timeUnknown),
    location: {
      label: ctx?.birthLocation || ctx?.titleLocation || "Maui, Hawaiʻi",
      titleLocation: ctx?.titleLocation || ctx?.birthLocation || "MAUI",
      latDeg: toFiniteNumberOrNull(ctx?.latDeg),
      lonDeg: toFiniteNumberOrNull(ctx?.lonDeg),
      tzLabel: ctx?.tzLabel || "",
    },
    customName: ctx?.customName || "",
    customTitle: ctx?.customTitle || "",
    presetId,
  });
  const cleanOverride = overrideSunSign && Object.hasOwn(ZODIAC_GLYPHS, overrideSunSign)
    ? overrideSunSign
    : null;
  if (cleanOverride) {
    const overrideGlyph = asMonochromeGlyph(ZODIAC_GLYPHS[cleanOverride]);
    const signChanged = String(model.sunSign || "").toLowerCase() !== cleanOverride.toLowerCase();
    let updatedCells = model.cells;
    if (Array.isArray(model.cells) && model.cells[0] && /sun/i.test(model.cells[0].body || model.cells[0].label || "")) {
      const sunCell = model.cells[0];
      updatedCells = [
        {
          ...sunCell,
          sign: cleanOverride,
          signName: cleanOverride,
          signGlyph: overrideGlyph,
          degLabel: signChanged ? "" : (sunCell.degLabel || ""),
        },
        ...model.cells.slice(1),
      ];
    }
    return {
      ...model,
      sunSign: cleanOverride,
      sunGlyph: overrideGlyph,
      cells: updatedCells,
      moonSign: birthChart ? model.moonSign : (ctx?.moonSign || model.moonSign),
      risingSign: birthChart ? model.risingSign : (!ctx?.timeUnknown ? (ctx?.risingSign || model.risingSign) : ""),
    };
  }
  if (!birthChart && ctx?.sunSign && Object.hasOwn(ZODIAC_GLYPHS, ctx.sunSign)) {
    return {
      ...model,
      sunSign: ctx.sunSign,
      sunGlyph: asMonochromeGlyph(ZODIAC_GLYPHS[ctx.sunSign]),
      moonSign: ctx?.moonSign || model.moonSign,
      risingSign: !ctx?.timeUnknown ? (ctx?.risingSign || model.risingSign) : "",
    };
  }
  return model;
}

const SHIRT_COLOR_SWATCHES = TEE_COLOR_SWATCHES;

export const DEFAULT_HEAVENS_COMMERCE_CATALOG = Object.freeze({
  tarot: HEAVENS_TAROT_EDITIONS,
  posters: HEAVENS_POSTER_SIZES,
  tees: HEAVENS_TEE_BLANKS,
  sub49UsShippingCents: SUB_49_US_SHIPPING_CENTS,
  intlShippingCents: HEAVENS_TEE.shippingIntlCents,
  fullFolioThresholdCents: FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
});

function formatUsd(cents) {
  const n = Number(cents || 0) / 100;
  return n % 1 === 0 ? `$${n.toFixed(0)}` : `$${n.toFixed(2)}`;
}

function generateUuidV4() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createHeavensCommerceStudio({
  drawerEl,
  backdropEl,
  closeBtn,
  capturePlate,
  getContext,
  entitlements,
  stateBus = null,
} = {}) {
  if (!drawerEl) {
    return { open() {}, close() {}, syncFromContext() {}, isOpen: () => false };
  }

  let catalog = {
    ...DEFAULT_HEAVENS_COMMERCE_CATALOG,
    posters: { ...DEFAULT_HEAVENS_COMMERCE_CATALOG.posters },
    tees: { ...DEFAULT_HEAVENS_COMMERCE_CATALOG.tees },
  };

  let isOpen = false;
  let activeTab = "poster"; // "poster" | "tee" | "membership"
  let capturedDataUrl = null;
  let trimmedPlateUrl = null;
  let teePreviewToken = 0;
  let checkoutBusy = false;
  let liveQuote = null;
  let quoteAbort = null;

  const selection = {
    size: "16x20",
    finish: "fine-art", // "fine-art" | "cotton" | "gold-foil" | "framed" | "framed-gold-foil"
    frameColor: "black",
    tarotEdition: HEAVENS_TAROT.defaultEdition,
    country: "US",
    blankId: "CC-1717",
    shirtColor: "pepper",
    shirtSize: "L",
    sunSign: "Gemini",
    coupon: "",
    proofApproved: true,
  };

  // Pricing & options are locked to prints/catalog-ssot.mjs; optionally read bundled ./data/merch-catalog.json
  // strictly for supplementary catalog annotations without overriding SSOT retail prices.
  if (typeof fetch === "function") {
    fetch("./data/merch-catalog.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!json?.products) return;
        const prints = Array.isArray(json.products.prints_and_keepsakes) ? json.products.prints_and_keepsakes : [];
        for (const item of prints) {
          const dim = item.dimensions_in;
          if (!dim || !catalog.posters[dim]) continue;
          if (item.category === "metallic_gold_foil" || item.category === "framed_plate") {
            catalog.posters[dim] = { ...catalog.posters[dim] };
          }
        }
        if (isOpen) render();
      })
      .catch(() => {});
  }

  // DOM Elements inside `#heavens-order-drawer`
  const tabBtns = Array.from(drawerEl.querySelectorAll("[data-order-tab]"));
  const posterPane = drawerEl.querySelector("#order-pane-poster");
  const tarotPane = drawerEl.querySelector("#order-pane-tarot");
  const tarotPreviewImg = drawerEl.querySelector("#order-tarot-preview");
  const tarotSpecEl = drawerEl.querySelector("#order-tarot-spec");
  const tarotEditionBtns = Array.from(drawerEl.querySelectorAll("[data-tarot-edition]"));
  const teePane = drawerEl.querySelector("#order-pane-tee");
  const membershipPane = drawerEl.querySelector("#order-pane-membership");
  const posterPreviewImg = drawerEl.querySelector("#order-poster-preview");
  const posterCaptionEl = drawerEl.querySelector("#order-poster-caption");
  const sizeBtns = Array.from(drawerEl.querySelectorAll("[data-poster-size]"));
  const finishBtns = Array.from(drawerEl.querySelectorAll("[data-poster-finish]"));
  const frameRow = drawerEl.querySelector("#order-frame-row");
  const frameBtns = Array.from(drawerEl.querySelectorAll("[data-frame-color]"));
  const countrySelect = drawerEl.querySelector("#order-country");
  const couponInput = drawerEl.querySelector("#order-coupon");
  const perkHintEl = drawerEl.querySelector("#order-perk-hint");

  // Tee controls
  const teeBlankBtns = Array.from(drawerEl.querySelectorAll("[data-tee-blank]"));
  const teeColorHost = drawerEl.querySelector("#order-tee-colors");
  const teeSizeBtns = Array.from(drawerEl.querySelectorAll("[data-tee-size]"));
  const teeSignSelect = drawerEl.querySelector("#order-tee-sign");
  const teeFrontCard = drawerEl.querySelector("#order-tee-front-mock");
  const teeFrontSignEl = drawerEl.querySelector("#order-tee-front-sign");
  const teeFrontGlyphEl = drawerEl.querySelector("#order-tee-front-glyph");
  const teeBackCard = drawerEl.querySelector("#order-tee-back-mock");
  const teeBackImg = drawerEl.querySelector("#order-tee-back-img");
  const teeSpecEl = drawerEl.querySelector("#order-tee-spec");

  // Summary & checkout action
  const fullStoreLinkEl = drawerEl.querySelector("#order-full-store-link");
  const footerSummaryEl = drawerEl.querySelector("#order-checkout-footer");
  const priceMainEl = drawerEl.querySelector("#order-price-main");
  const priceMetaEl = drawerEl.querySelector("#order-price-meta");
  const flywheelBadgeEl = drawerEl.querySelector("#order-flywheel-badge");
  const proofCheckbox = drawerEl.querySelector("#order-proof-approved");
  const checkoutBtn = drawerEl.querySelector("#btn-order-stripe-checkout");
  const statusEl = drawerEl.querySelector("#order-status-msg");

  // Membership / Restore controls
  const memberStatusEl = drawerEl.querySelector("#order-member-status");
  const btnRestorePurchases = drawerEl.querySelector("#btn-order-restore-purchases");
  const tierActionBtns = Array.from(drawerEl.querySelectorAll("[data-membership-action]"));

  function computeLocalEstimate() {
    const isUs = selection.country === "US";
    let itemCents = catalog.posters["16x20"].fineArt;
    let shippingCents = 0;

    if (activeTab === "tarot") {
      const ed = catalog.tarot[selection.tarotEdition] || catalog.tarot[HEAVENS_TAROT.defaultEdition];
      itemCents = ed.retailCents;
      shippingCents = isUs
        ? (itemCents >= catalog.fullFolioThresholdCents ? 0 : ed.usShippingCents)
        : ed.intlShippingCents;
    } else if (activeTab === "tee") {
      const blank = catalog.tees[selection.blankId] || catalog.tees["CC-1717"];
      itemCents = blank.retailCents + (selection.shirtSize === "2XL" ? blank.xxlSurcharge : 0);
      shippingCents = isUs
        ? (itemCents >= catalog.fullFolioThresholdCents ? blank.usShippingCents : catalog.sub49UsShippingCents)
        : blank.intlShippingCents;
    } else {
      const spec = catalog.posters[selection.size] || catalog.posters["16x20"];
      if (selection.finish === "cotton") itemCents = spec.cotton;
      else if (selection.finish === "gold-foil") itemCents = spec.goldFoil || spec.fineArt;
      else if (selection.finish === "framed") itemCents = spec.framed;
      else if (selection.finish === "framed-gold-foil") itemCents = spec.framedGoldFoil || spec.framed;
      else itemCents = spec.fineArt;
      shippingCents = isUs
        ? (itemCents >= catalog.fullFolioThresholdCents ? 0 : catalog.sub49UsShippingCents)
        : catalog.intlShippingCents;
    }

    const code = String(selection.coupon || "").trim().toUpperCase();
    const couponSpec = COUPONS[code] || null;
    let discount = 0;
    if (couponSpec?.type === "fixed_cents") {
      discount = Math.min(couponSpec.amountCents, Math.max(0, itemCents - 100));
    } else if (couponSpec?.type === "percent") {
      discount = Math.round((itemCents * couponSpec.percent) / 100);
    }

    const netItem = itemCents - discount;
    const total = netItem + shippingCents;
    return {
      item: netItem,
      shipping: shippingCents,
      discount,
      total,
      unlocksFullFolio: total >= catalog.fullFolioThresholdCents,
      estimated: true,
    };
  }

  function buildQuotePayload() {
    const ctx = typeof getContext === "function" ? getContext() : {};
    const timeUnknown = Boolean(ctx.timeUnknown);
    const safeBirthTime = timeUnknown ? "" : (ctx.birthTime || "");
    const safeRisingSign = timeUnknown ? "" : (ctx.risingSign || "");
    if (activeTab === "tarot") {
      return {
        heavensProduct: "heavens_tarot",
        tarotEdition: selection.tarotEdition,
        country: selection.country,
        coupon: selection.coupon || undefined,
        preset: ctx.preset || "ASA_SMITH_1850",
        skyVeil: ctx.skyVeil || DEFAULT_SKY_VEIL,
        pattern: "tarot-arcana",
        title: ctx.title || "Map of the Heavens \u00b7 Tarot Card",
        subtitle: ctx.subtitle || "",
        birthDate: ctx.birthDate || "",
        birthTime: safeBirthTime,
        timeKnown: !timeUnknown,
        timeUnknown,
        birthLocation: ctx.birthLocation || "",
        sunSign: ctx.sunSign || selection.sunSign,
        moonSign: ctx.moonSign || "",
        risingSign: safeRisingSign,
      };
    }
    if (activeTab === "tee") {
      return {
        heavensProduct: "heavens_tee",
        teeTrack: "track_b",
        blankId: selection.blankId,
        shirtColor: selection.shirtColor,
        shirtSize: selection.shirtSize,
        sunSign: selection.sunSign,
        country: selection.country,
        coupon: selection.coupon || undefined,
        preset: ctx.preset || "ASA_SMITH_1850",
        skyVeil: ctx.skyVeil || DEFAULT_SKY_VEIL,
        pattern: "magic-square",
        title: `${selection.sunSign} Birth Sky \u00b7 Heavyweight Tee`,
        subtitle: ctx.subtitle || "",
        birthDate: ctx.birthDate || "",
        birthTime: safeBirthTime,
        timeKnown: !timeUnknown,
        timeUnknown,
        birthLocation: ctx.birthLocation || "",
        moonSign: ctx.moonSign || "",
        risingSign: safeRisingSign,
      };
    }
    const deliveryFormat = selection.finish === "framed" || selection.finish === "framed-gold-foil" ? "framed" : "print";
    const paperType = selection.finish === "gold-foil" || selection.finish === "framed-gold-foil"
      ? "gold-foil"
      : selection.finish === "cotton" ? "cotton" : "fine-art";
    return {
      heavensProduct: "heavens_poster",
      size: selection.size,
      deliveryFormat,
      paperType,
      frameColor: selection.frameColor,
      country: selection.country,
      coupon: selection.coupon || undefined,
      preset: ctx.preset || "AHSOKA_HOLO",
      skyVeil: ctx.skyVeil || DEFAULT_SKY_VEIL,
      title: ctx.title || "Map of the Heavens",
      subtitle: ctx.subtitle || "",
      birthDate: ctx.birthDate || "",
      birthTime: safeBirthTime,
      timeKnown: !timeUnknown,
      timeUnknown,
      birthLocation: ctx.birthLocation || "",
      sunSign: ctx.sunSign || selection.sunSign,
      moonSign: ctx.moonSign || "",
      risingSign: safeRisingSign,
    };
  }

  async function resolvePrintsRequestHeaders() {
    const headers = { "Content-Type": "application/json" };
    if (typeof window !== "undefined" && window.PathfindrAuth) {
      try {
        if (!window.PathfindrAuth.initialized && typeof window.PathfindrAuth.init === "function") {
          await window.PathfindrAuth.init();
        }
        if (window.PathfindrAuth.client?.auth?.getSession) {
          const { data } = await window.PathfindrAuth.client.auth.getSession();
          const accessToken = data?.session?.access_token || null;
          if (accessToken) {
            headers.Authorization = `Bearer ${accessToken}`;
          }
        }
      } catch {
        // Guest / offline gracefully proceeds without Authorization header
      }
    }
    return headers;
  }

  async function refreshLiveQuote() {
    if (activeTab === "membership") return;
    if (quoteAbort) {
      try { quoteAbort.abort(); } catch {}
    }
    liveQuote = null;
    updatePriceDisplay();
    if (typeof fetch !== "function") return;
    quoteAbort = typeof AbortController !== "undefined" ? new AbortController() : null;
    try {
      const headers = await resolvePrintsRequestHeaders();
      if (quoteAbort?.signal?.aborted) return;
      const res = await fetch(resolvePrintsApiUrl("quote"), {
        method: "POST",
        headers,
        body: JSON.stringify(buildQuotePayload()),
        signal: quoteAbort?.signal,
      });
      if (res.ok) {
        const json = await res.json();
        if (json && Number.isSafeInteger(json.total)) {
          liveQuote = json;
          updatePriceDisplay();
        }
      }
    } catch {
      // Offline / local preview gracefully retains exact locked estimate
    }
  }

  function updatePriceDisplay() {
    const q = liveQuote || computeLocalEstimate();
    if (priceMainEl) priceMainEl.textContent = formatUsd(q.total);
    if (priceMetaEl) {
      const shipTxt = q.shipping === 0
        ? (selection.country === "US" ? "Free US Shipping" : "Shipping included")
        : `+ ${formatUsd(q.shipping)} shipping`;
      const discTxt = q.discount ? ` \u00b7 Saved ${formatUsd(q.discount)}` : "";
      priceMetaEl.textContent = `${shipTxt}${discTxt} \u00b7 Easy Checkout (Apple Pay & Card)`;
    }
    if (flywheelBadgeEl) {
      if (isNativeIOS()) {
        // Keep archival print & free shipping perks visible while avoiding Apple 3.1.1 digital-unlock steering
        flywheelBadgeEl.hidden = !q.unlocksFullFolio;
        if (q.unlocksFullFolio) {
          flywheelBadgeEl.textContent = "\u2726 Free US Shipping included on archival orders $49+";
        }
      } else {
        flywheelBadgeEl.hidden = !q.unlocksFullFolio;
        if (q.unlocksFullFolio) {
          const shortPrice = HEAVENS_PRICING.tiers.full_folio?.priceLabel?.split(/\s+/)?.[0] || "$3";
          flywheelBadgeEl.textContent = `\u2726 Orders $49+ unlock Early Access (${shortPrice}) free + Free US Shipping`;
        }
      }
    }
  }

  function renderTeeColorSwatches() {
    if (!teeColorHost) return;
    const blank = catalog.tees[selection.blankId] || catalog.tees["CC-1717"];
    if (!blank.colorways.includes(selection.shirtColor)) {
      selection.shirtColor = blank.colorways[0];
    }
    teeColorHost.textContent = "";
    for (const colorId of blank.colorways) {
      const sw = SHIRT_COLOR_SWATCHES[colorId] || SHIRT_COLOR_SWATCHES.black;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `order-swatch-btn${selection.shirtColor === colorId ? " is-active" : ""}`;
      btn.setAttribute("aria-pressed", String(selection.shirtColor === colorId));
      const dot = document.createElement("span");
      dot.className = "order-swatch-dot";
      dot.style.background = sw.bg;
      dot.style.borderColor = sw.border;
      const lbl = document.createElement("span");
      lbl.textContent = sw.label;
      btn.appendChild(dot);
      btn.appendChild(lbl);
      btn.addEventListener("click", () => {
        selection.shirtColor = colorId;
        render();
        refreshLiveQuote();
      });
      teeColorHost.appendChild(btn);
    }
  }

  function render() {
    for (const btn of tabBtns) {
      const on = btn.dataset.orderTab === activeTab;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", String(on));
    }
    if (posterPane) posterPane.hidden = activeTab !== "poster";
    if (tarotPane) tarotPane.hidden = activeTab !== "tarot";
    if (teePane) teePane.hidden = activeTab !== "tee";
    if (membershipPane) membershipPane.hidden = activeTab !== "membership";
    if (footerSummaryEl) footerSummaryEl.hidden = activeTab === "membership";

    // Poster options sync (strictly obeys SSOT per-size finishes, verified gold-foil gate & verified frame colors)
    const sizeSpec = catalog.posters[selection.size] || catalog.posters["16x20"];
    const goldFoilEnabled = Boolean(HEAVENS_POSTER.goldFoilEnabled);
    const allowedFrames = getPosterFrameColors(selection.size);
    if (selection.finish === "framed-gold-foil" && (!goldFoilEnabled || !sizeSpec.framedGoldFoil)) {
      selection.finish = "framed";
    }
    if (selection.finish === "gold-foil" && (!goldFoilEnabled || !sizeSpec.goldFoil)) {
      selection.finish = "fine-art";
    }
    if (!allowedFrames.includes(selection.frameColor)) {
      selection.frameColor = allowedFrames[0] || "black";
    }
    for (const btn of sizeBtns) {
      const on = btn.dataset.posterSize === selection.size;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    for (const btn of finishBtns) {
      const f = btn.dataset.posterFinish;
      const isFoilFinish = f === "gold-foil" || f === "framed-gold-foil";
      const hiddenByGate = isFoilFinish && !goldFoilEnabled;
      const disabled =
        hiddenByGate ||
        (f === "framed-gold-foil" && !sizeSpec.framedGoldFoil) ||
        (f === "gold-foil" && !sizeSpec.goldFoil);
      btn.hidden = hiddenByGate;
      btn.disabled = disabled;
      btn.classList.toggle("is-active", f === selection.finish);
      btn.setAttribute("aria-pressed", String(f === selection.finish));
    }
    const showFrames = selection.finish === "framed" || selection.finish === "framed-gold-foil";
    if (frameRow) frameRow.hidden = !showFrames;
    for (const btn of frameBtns) {
      const c = btn.dataset.frameColor;
      const supported = allowedFrames.includes(c);
      btn.disabled = !supported;
      btn.hidden = !supported;
      const on = c === selection.frameColor;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }

    // Tarot options sync
    const tarotSpec = catalog.tarot[selection.tarotEdition] || catalog.tarot[HEAVENS_TAROT.defaultEdition];
    for (const btn of tarotEditionBtns) {
      const on = btn.dataset.tarotEdition === selection.tarotEdition;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    if (tarotSpecEl && tarotSpec) {
      tarotSpecEl.textContent = `${tarotSpec.finishSpec} \u00b7 ${formatUsd(tarotSpec.retailCents)}`;
    }

    // Tee options & live Front + Back mockup preview (hide unverified blanks lacking blueprintId)
    let blank = catalog.tees[selection.blankId] || catalog.tees["CC-1717"];
    if (blank.availableForCheckout === false || !blank.blueprintId) {
      selection.blankId = "CC-1717";
      blank = catalog.tees["CC-1717"];
    }
    for (const btn of teeBlankBtns) {
      const btnBlank = catalog.tees[btn.dataset.teeBlank];
      const unavailable = !btnBlank || btnBlank.availableForCheckout === false || !btnBlank.blueprintId;
      btn.hidden = unavailable;
      btn.disabled = unavailable;
      const on = btn.dataset.teeBlank === selection.blankId;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    renderTeeColorSwatches();
    for (const btn of teeSizeBtns) {
      const on = btn.dataset.teeSize === selection.shirtSize;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    if (teeSignSelect) teeSignSelect.value = selection.sunSign;
    const sw = SHIRT_COLOR_SWATCHES[selection.shirtColor] || SHIRT_COLOR_SWATCHES.pepper;
    if (teeFrontCard) {
      teeFrontCard.style.background = sw.bg;
      teeFrontCard.style.color = sw.ink;
      teeFrontCard.style.borderColor = sw.border;
    }
    if (teeBackCard) {
      teeBackCard.style.background = sw.bg;
      teeBackCard.style.borderColor = sw.border;
    }
    if (teeFrontSignEl) teeFrontSignEl.textContent = `${selection.sunSign} \u00b7 4\u00d74 Arcane Magic Square`;
    if (teeFrontGlyphEl) teeFrontGlyphEl.textContent = asMonochromeGlyph(ZODIAC_GLYPHS[selection.sunSign] || "\u2726");
    if (teeSpecEl) teeSpecEl.textContent = `${blank.name} \u00b7 ${blank.spec}`;

    if (capturedDataUrl) {
      if (posterPreviewImg) posterPreviewImg.src = capturedDataUrl;
      if (tarotPreviewImg) tarotPreviewImg.src = capturedDataUrl;
      if (teeBackImg && typeof document !== "undefined") {
        const token = ++teePreviewToken;
        const previewCtx = typeof getContext === "function" ? getContext() : {};
        const previewModel = buildDrawerMerchModel(previewCtx, selection.sunSign);
        const lightGarment = sw.inkPolarity === "light";
        Promise.resolve(trimmedPlateUrl || trimCapturedPlateSafe(capturedDataUrl))
          .then((trimmed) => {
            if (!trimmed || token !== teePreviewToken) return null;
            trimmedPlateUrl = trimmed;
            return renderTeeBackArtworkCanvas(trimmed, previewModel, {
              lightGarment,
              width: 640,
              height: 785,
            });
          })
          .then((canvas) => {
            if (canvas && token === teePreviewToken && teeBackImg) {
              teeBackImg.src = canvas.toDataURL("image/png");
            }
          })
          .catch(() => {});
      }
    }

    const ctx = typeof getContext === "function" ? getContext() : {};
    if (fullStoreLinkEl && typeof window !== "undefined") {
      try {
        const activeProduct = activeTab === "tee" ? "tee" : activeTab === "tarot" ? "tarot" : "poster";
        if (typeof ctx.buildStorefrontUrl === "function") {
          fullStoreLinkEl.href = ctx.buildStorefrontUrl(activeProduct);
        } else if (typeof ctx.storefrontUrl === "string" && ctx.storefrontUrl) {
          const u = new URL(ctx.storefrontUrl, window.location.origin);
          u.searchParams.set("product", activeProduct);
          if (isNativeIOS()) u.searchParams.set("platform", "ios");
          fullStoreLinkEl.href = isNativeCapacitor()
            ? `https://www.pathfindr.world${u.pathname}${u.search}`
            : `${u.pathname}${u.search}`;
        } else {
          const u = new URL("/prints/", window.location.origin);
          if (ctx.birthDate) u.searchParams.set("date", ctx.birthDate);
          if (ctx.birthTime && !ctx.timeUnknown) {
            u.searchParams.set("time", String(ctx.birthTime).slice(0, 5));
            u.searchParams.set("exact", "1");
          } else {
            u.searchParams.set("exact", "0");
          }
          const latNum = toFiniteNumberOrNull(ctx.latDeg);
          const lonNum = toFiniteNumberOrNull(ctx.lonDeg);
          if (latNum !== null && lonNum !== null) {
            u.searchParams.set("lat", latNum.toFixed(4));
            u.searchParams.set("lon", lonNum.toFixed(4));
          }
          if (ctx.birthLocation) u.searchParams.set("label", ctx.birthLocation);
          if (ctx.ianaTz) u.searchParams.set("ianaTz", String(ctx.ianaTz));
          if (ctx.tzOffset) u.searchParams.set("tzOffset", String(ctx.tzOffset));
          if (ctx.preset) u.searchParams.set("preset", ctx.preset);
          if (ctx.skyVeil) u.searchParams.set("veil", ctx.skyVeil);
          if (ctx.skyMode) u.searchParams.set("mode", ctx.skyMode);
          if (typeof ctx.showGoldMarkers === "boolean") u.searchParams.set("gold", ctx.showGoldMarkers ? "1" : "0");
          if (typeof ctx.showCyanMarkers === "boolean") u.searchParams.set("cyan", ctx.showCyanMarkers ? "1" : "0");
          if (typeof ctx.showAspectBeams === "boolean") u.searchParams.set("beams", ctx.showAspectBeams ? "1" : "0");
          if (ctx.duneShowing && typeof ctx.duneShowing === "object") {
            if (ctx.duneShowing.theaterName) u.searchParams.set("duneTheater", String(ctx.duneShowing.theaterName).slice(0, 64));
            if (ctx.duneShowing.dateStr) u.searchParams.set("duneDate", String(ctx.duneShowing.dateStr));
            if (ctx.duneShowing.timeStr) u.searchParams.set("duneTime", String(ctx.duneShowing.timeStr).slice(0, 5));
          }
          if (Array.isArray(ctx.focusedConstellations) && ctx.focusedConstellations.length) {
            u.searchParams.set("focus", ctx.focusedConstellations.join(","));
          }
          u.searchParams.set("product", activeProduct);
          if (isNativeIOS()) u.searchParams.set("platform", "ios");
          fullStoreLinkEl.href = isNativeCapacitor()
            ? `https://www.pathfindr.world${u.pathname}${u.search}`
            : `${u.pathname}${u.search}`;
        }
      } catch {}
    }
    if (posterCaptionEl) {
      posterCaptionEl.textContent = ctx.subtitle || `${ctx.title || "Map of the Heavens"} \u00b7 300 DPI Archival Edition`;
    }

    // Entitlements perk hint & membership state
    const perk = entitlements?.getPhysicalPerk?.();
    if (perkHintEl) {
      if (perk) {
        perkHintEl.hidden = false;
        perkHintEl.textContent = `Member Perk Ready: Apply ${perk.code} (${perk.label})`;
      } else {
        perkHintEl.hidden = true;
      }
    }
    if (memberStatusEl && entitlements) {
      const st = entitlements.getState();
      const tierInfo = HEAVENS_PRICING.tiers[st.tier] || HEAVENS_PRICING.tiers.free;
      if (isNativeIOS()) {
        const tierName = st.tier === "full_folio" ? "Pathfindr Pass" : tierInfo.name;
        memberStatusEl.textContent = `Current Tier: ${tierName} \u00b7 Digital membership billed via App Store \u00b7 Archival prints & tees via Easy Checkout`;
      } else {
        memberStatusEl.textContent = `Current Tier: ${tierInfo.name} (${tierInfo.priceLabel || tierInfo.monthlyLabel}) \u00b7 Digital Rail: ${st.digitalPaymentRail === "revenuecat_iap" ? "App Store / Google Play IAP" : "Stripe Checkout"} \u00b7 Physical Rail: Easy Checkout (Apple Pay & Card)`;
      }
    }
    if (btnRestorePurchases) {
      btnRestorePurchases.hidden = false;
    }

    updatePriceDisplay();
  }

  async function startStripeCheckout() {
    if (checkoutBusy) return;
    if (proofCheckbox && !proofCheckbox.checked) {
      if (statusEl) statusEl.textContent = "Please approve your sky plate proof before checkout.";
      return;
    }
    checkoutBusy = true;
    if (checkoutBtn) {
      checkoutBtn.disabled = true;
      checkoutBtn.textContent = "Opening Easy Checkout\u2026";
    }
    if (statusEl) statusEl.textContent = "Uploading your custom celestial plate for archival review\u2026";

    try {
      const rawUrl = capturedDataUrl || (typeof capturePlate === "function" ? capturePlate() : null);
      if (!rawUrl) throw Error("Could not capture the sky plate canvas.");
      const ctx = typeof getContext === "function" ? getContext() : {};
      const sunSignOverride = activeTab === "tee"
        ? selection.sunSign
        : (ctx?.natalChart ? null : selection.sunSign);
      const merchModel = buildDrawerMerchModel(ctx, sunSignOverride);
      const productKind = activeTab === "tarot"
        ? "heavens_tarot"
        : activeTab === "tee"
          ? "heavens_tee"
          : "heavens_poster";
      const sw = SHIRT_COLOR_SWATCHES[selection.shirtColor] || SHIRT_COLOR_SWATCHES.pepper;
      const bundle = await buildCheckoutArtworkBundle({
        rawPlateUrl: rawUrl,
        trimmedPlateUrl,
        merchModel,
        productKind,
        size: selection.size,
        tarotEdition: selection.tarotEdition,
        lightGarment: sw.inkPolarity === "light",
        maxPayloadBytes: MAX_CHECKOUT_PAYLOAD_BYTES,
      });
      const uploadDataUrl = bundle.artworkDataUrl;
      const extraArtFields = {
        ...(bundle.extraArtFields.frontArtworkDataUrl ? { frontArtworkDataUrl: bundle.extraArtFields.frontArtworkDataUrl } : {}),
        ...(bundle.extraArtFields.backArtworkDataUrl ? { backArtworkDataUrl: bundle.extraArtFields.backArtworkDataUrl } : {}),
        ...(Array.isArray(bundle.extraArtFields.extraArtworkDataUrls) ? { extraArtworkDataUrls: bundle.extraArtFields.extraArtworkDataUrls } : {}),
      };
      const requestId = generateUuidV4();
      const quoteSnap = liveQuote || computeLocalEstimate();
      const payload = {
        ...buildQuotePayload(),
        requestId,
        proofApproved: true,
        artworkDataUrl: uploadDataUrl,
        ...extraArtFields,
        attribution: collectHeavensAttribution(),
      };
      const serializedPayload = JSON.stringify(payload);
      if (serializedPayload.length > MAX_CHECKOUT_PAYLOAD_BYTES) {
        throw Error("Artwork payload exceeded the upload limit. Please try again.");
      }
      trackHeavensCheckout({
        productKind: payload.heavensProduct,
        sku: quoteSnap.sku || `${payload.heavensProduct}_${payload.size || payload.shirtSize || "16x20"}`,
        valueUsd: (quoteSnap.total || 7900) / 100,
        size: payload.size || payload.shirtSize,
        finish: payload.paperType || payload.blankId,
      });
      const headers = await resolvePrintsRequestHeaders();
      const res = await fetch(resolvePrintsApiUrl("checkout"), {
        method: "POST",
        headers,
        body: serializedPayload,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        throw Error(json.error || "Checkout could not start right now. Please try again or email help@pathfindr.world.");
      }
      let checkoutUrl;
      try {
        checkoutUrl = new URL(json.url);
      } catch {
        throw Error("Checkout returned an invalid redirect URL.");
      }
      if (checkoutUrl.protocol !== "https:" || !checkoutUrl.href.startsWith("https://checkout.stripe.com/")) {
        throw Error("Checkout returned an unverified payment URL.");
      }
      if (statusEl) statusEl.textContent = "Opening Easy Checkout (Apple Pay & Card)\u2026";
      if (isNativeCapacitor()) {
        // Keep Capacitor WebView intact (Apple 3.1.3(e) external/system browser sheet)
        if (typeof window.PathfindrPayments?.purchasePhysicalProduct === "function") {
          const opened = await window.PathfindrPayments.purchasePhysicalProduct({ checkoutUrl: checkoutUrl.href });
          if (!opened?.success) throw Error(opened?.error || "Could not open external checkout.");
        } else if (window.Capacitor?.Plugins?.Browser?.open) {
          await window.Capacitor.Plugins.Browser.open({ url: checkoutUrl.href, presentationStyle: "popover" });
        } else {
          window.open(checkoutUrl.href, "_blank", "noopener,noreferrer");
        }
      } else {
        window.location.assign(checkoutUrl.href);
      }
    } catch (err) {
      if (statusEl) statusEl.textContent = err?.message || "Checkout could not start right now.";
    } finally {
      checkoutBusy = false;
      if (checkoutBtn) {
        checkoutBtn.disabled = false;
        checkoutBtn.textContent = "Easy Checkout \u00b7 Apple Pay & Card";
      }
    }
  }

  // Event wiring
  for (const btn of tabBtns) {
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.orderTab || "poster";
      if (statusEl) statusEl.textContent = "";
      render();
      refreshLiveQuote();
      const est = computeLocalEstimate();
      trackHeavensViewOrder({
        productKind: activeTab === "tee" ? "heavens_tee" : activeTab === "tarot" ? "heavens_tarot" : "heavens_poster",
        valueUsd: est.total / 100,
      });
    });
  }
  for (const btn of sizeBtns) {
    btn.addEventListener("click", () => {
      selection.size = btn.dataset.posterSize || "16x20";
      render();
      refreshLiveQuote();
    });
  }
  for (const btn of finishBtns) {
    btn.addEventListener("click", () => {
      selection.finish = btn.dataset.posterFinish || "fine-art";
      render();
      refreshLiveQuote();
    });
  }
  for (const btn of frameBtns) {
    btn.addEventListener("click", () => {
      selection.frameColor = btn.dataset.frameColor || "black";
      render();
      refreshLiveQuote();
    });
  }
  for (const btn of tarotEditionBtns) {
    btn.addEventListener("click", () => {
      selection.tarotEdition = btn.dataset.tarotEdition || HEAVENS_TAROT.defaultEdition;
      render();
      refreshLiveQuote();
    });
  }
  for (const btn of teeBlankBtns) {
    btn.addEventListener("click", () => {
      selection.blankId = btn.dataset.teeBlank || "CC-1717";
      render();
      refreshLiveQuote();
    });
  }
  for (const btn of teeSizeBtns) {
    btn.addEventListener("click", () => {
      selection.shirtSize = btn.dataset.teeSize || "L";
      render();
      refreshLiveQuote();
    });
  }
  teeSignSelect?.addEventListener("change", () => {
    selection.sunSign = teeSignSelect.value || "Gemini";
    render();
    refreshLiveQuote();
  });
  countrySelect?.addEventListener("change", () => {
    selection.country = countrySelect.value || "US";
    render();
    refreshLiveQuote();
  });
  let couponTimer = null;
  couponInput?.addEventListener("input", () => {
    selection.coupon = couponInput.value.trim().toUpperCase();
    clearTimeout(couponTimer);
    couponTimer = setTimeout(() => {
      updatePriceDisplay();
      refreshLiveQuote();
    }, 240);
  });
  perkHintEl?.addEventListener("click", () => {
    const perk = entitlements?.getPhysicalPerk?.();
    if (!perk) return;
    selection.coupon = perk.code;
    if (couponInput) couponInput.value = perk.code;
    updatePriceDisplay();
    refreshLiveQuote();
  });
  fullStoreLinkEl?.addEventListener("click", async (e) => {
    trackHeavensEvent("heavens_shop_clicked", {
      product: activeTab || "all",
      surface: "commerce_drawer",
    }, { funnelStep: "heavens_shop_clicked", urgent: true, beacon: true });
    if (!isNativeCapacitor()) return;
    e.preventDefault();
    e.stopPropagation();
    const rawHref = fullStoreLinkEl.getAttribute("href") || "/prints/";
    const prodOrigin = (window.PathfindrConfig?.heavensApiOrigin || "https://www.pathfindr.world").replace(/\/$/, "");
    let targetUrl = /^https?:\/\//i.test(rawHref)
      ? rawHref
      : `${prodOrigin}${rawHref.startsWith("/") ? rawHref : `/${rawHref}`}`;
    if (isNativeIOS() && /pathfindr\.world/i.test(targetUrl) && !/[?&]platform=ios\b/i.test(targetUrl)) {
      const hashIdx = targetUrl.indexOf("#");
      const base = hashIdx >= 0 ? targetUrl.slice(0, hashIdx) : targetUrl;
      const hash = hashIdx >= 0 ? targetUrl.slice(hashIdx) : "";
      targetUrl = `${base}${base.includes("?") ? "&" : "?"}platform=ios${hash}`;
    }
    if (window.Capacitor?.Plugins?.Browser?.open) {
      await window.Capacitor.Plugins.Browser.open({ url: targetUrl, presentationStyle: "popover" });
    } else {
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    }
  });
  checkoutBtn?.addEventListener("click", startStripeCheckout);
  closeBtn?.addEventListener("click", () => setOpen(false));
  backdropEl?.addEventListener("click", () => setOpen(false));

  const memberFeedbackEl = drawerEl.querySelector("#order-member-feedback");

  btnRestorePurchases?.addEventListener("click", async () => {
    if (!entitlements) return;
    const outEl = memberFeedbackEl || statusEl;
    if (outEl) outEl.textContent = "Checking purchases\u2026";
    const res = await entitlements.restorePurchases();
    if (outEl) {
      const tierLabel = isNativeIOS()
        ? (res.tier === "full_folio" ? "Pathfindr Pass" : (res.tier === "daily_oracle" ? "Guided Briefings" : res.tier.replace("_", " ")))
        : res.tier.replace("_", " ");
      outEl.textContent = res.restored
        ? `Restored ${tierLabel} entitlement.`
        : (res.error || (isNativeIOS() ? "No prior App Store or account purchases found." : "No prior App Store, Google Play, or account purchases found."));
    }
    render();
  });

  for (const btn of tierActionBtns) {
    btn.addEventListener("click", async () => {
      const target = btn.dataset.membershipAction;
      if (target === "physical_free_unlock") {
        activeTab = "poster";
        render();
        refreshLiveQuote();
        return;
      }

      const skuMap = {
        full_folio: "heavens_full_folio",
        daily_oracle_monthly: "heavens_daily_oracle_monthly",
        daily_oracle_annual: "heavens_daily_oracle_annual",
        daily_oracle: "heavens_daily_oracle_monthly",
      };
      const skuKey = skuMap[target];
      if (!skuKey) return;

      const outEl = memberFeedbackEl || statusEl;
      btn.disabled = true;
      if (outEl) outEl.textContent = "Connecting to secure checkout\u2026";
      try {
        if (typeof window !== "undefined" && typeof window.PathfindrPayments?.purchaseDigitalProduct === "function") {
          const result = await window.PathfindrPayments.purchaseDigitalProduct(skuKey, {
            successUrl: `${window.location.origin}/heavens/?checkout=success&sku=${encodeURIComponent(skuKey)}&session_id={CHECKOUT_SESSION_ID}`,
            cancelUrl: `${window.location.origin}/heavens/?checkout=cancelled`,
          });
          if (result?.redirected || result?.pending) {
            if (outEl) {
              outEl.textContent = isNativeIOS()
                ? "Confirming your App Store purchase\u2026"
                : "Redirecting to secure checkout\u2026 your pass unlocks automatically once payment is verified.";
            }
          } else if (result?.success) {
            // Immediate unlock ONLY for verified non-redirected purchases (e.g. native RevenueCat IAP)
            const mapped = entitlements?.applyPaymentsEntitlementResult?.(result, result.channel || "digital_purchase");
            if (!mapped) {
              if (skuKey === "heavens_full_folio") {
                entitlements?.setTier?.("full_folio", { unlockedVia: result.channel || "digital_purchase", printCreditAvailable: !isNativeIOS() });
              } else if (skuKey.startsWith("heavens_daily_oracle")) {
                entitlements?.setTier?.("daily_oracle", { unlockedVia: result.channel || "digital_purchase" });
              }
            }
            if (outEl) {
              const unlockedLabel = skuKey.startsWith("heavens_daily_oracle") ? "Guided Briefings" : "Pathfindr Pass";
              outEl.textContent = isNativeIOS()
                ? `Purchase complete \u2014 ${unlockedLabel} is unlocked.`
                : `Purchase complete \u2014 your ${unlockedLabel} tier is unlocked.`;
            }
            render();
          } else if (result?.cancelled) {
            if (outEl) outEl.textContent = "Checkout cancelled.";
          } else {
            if (outEl) {
              outEl.textContent = result?.error || (isNativeIOS()
                ? "App Store checkout is unavailable right now. Please try again in a moment."
                : "Digital checkout is unavailable right now \u2014 or order any $49+ Sky Plate / Heavyweight Tee to unlock Pathfindr Pass free.");
            }
          }
        } else if (outEl) {
          outEl.textContent = isNativeIOS()
            ? "App Store billing is loading. Please try again in a moment."
            : "Payments module is loading. Try again in a moment, or order any $49+ Sky Plate / Tee to unlock Pathfindr Pass free.";
        }
      } catch (err) {
        if (outEl) outEl.textContent = err?.message || "Could not start digital checkout right now.";
      } finally {
        btn.disabled = false;
      }
    });
  }

  function setOpen(next, { tab = null } = {}) {
    isOpen = Boolean(next);
    if (tab && ["poster", "tarot", "tee"].includes(tab)) {
      activeTab = tab;
    } else if (activeTab === "membership") {
      activeTab = "poster";
    }
    if (isOpen) {
      const ctx = typeof getContext === "function" ? getContext() : {};
      if (ctx.sunSign && Object.hasOwn(ZODIAC_GLYPHS, ctx.sunSign)) {
        selection.sunSign = ctx.sunSign;
      }
      if (typeof capturePlate === "function") {
        capturedDataUrl = capturePlate();
        trimmedPlateUrl = null;
      }
      if (statusEl) statusEl.textContent = "";
      render();
      refreshLiveQuote();
      const est = computeLocalEstimate();
      trackHeavensViewOrder({
        productKind: activeTab === "tee" ? "heavens_tee" : activeTab === "tarot" ? "heavens_tarot" : "heavens_poster",
        valueUsd: est.total / 100,
      });
    }
    drawerEl.hidden = !isOpen;
    if (backdropEl) backdropEl.hidden = !isOpen;
  }

  function syncFromContext({ recapturePlate = false } = {}) {
    if (!isOpen) return;
    const ctx = typeof getContext === "function" ? getContext() : {};
    if (ctx.sunSign && Object.hasOwn(ZODIAC_GLYPHS, ctx.sunSign)) {
      selection.sunSign = ctx.sunSign;
    }
    if (recapturePlate && typeof capturePlate === "function") {
      capturedDataUrl = capturePlate();
      trimmedPlateUrl = null;
    }
    render();
  }

  let unsubBus = null;
  if (stateBus && typeof stateBus.subscribe === "function") {
    unsubBus = stateBus.subscribe((busState, action) => {
      if (!isOpen || !busState) return;
      const t = action?.type || "";
      if (
        t === ACTION_TYPES.SET_THEME ||
        t === ACTION_TYPES.SET_VEIL ||
        t === ACTION_TYPES.SET_MODE ||
        t === ACTION_TYPES.SET_PROFILE ||
        t === ACTION_TYPES.SELECT_PERSONA ||
        t === ACTION_TYPES.SET_OBSERVER ||
        t === ACTION_TYPES.SET_SKY_STATE ||
        t === ACTION_TYPES.SET_OBSERVATION ||
        t === ACTION_TYPES.SET_LAYERS
      ) {
        const shouldRecapture =
          t === ACTION_TYPES.SET_THEME ||
          t === ACTION_TYPES.SET_VEIL ||
          t === ACTION_TYPES.SET_MODE ||
          t === ACTION_TYPES.SET_PROFILE ||
          t === ACTION_TYPES.SELECT_PERSONA ||
          t === ACTION_TYPES.SET_LAYERS;
        syncFromContext({ recapturePlate: shouldRecapture });
      }
    });
  }

  return {
    open: (opts = {}) => setOpen(true, opts),
    close: () => setOpen(false),
    syncFromContext,
    destroy: () => {
      if (typeof unsubBus === "function") {
        unsubBus();
        unsubBus = null;
      }
    },
    isOpen: () => isOpen,
    getSelection: () => ({ ...selection, activeTab }),
  };
}
