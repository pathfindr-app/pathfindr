(function () {
  'use strict';
  const Studio = window.PrintStudioEditions;
  if (!Studio) return;

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(window.location.search);
  const initialId = Studio.get(params.get('edition')) ? params.get('edition') : 'haleakala-geology';

  const state = {
    editionId: initialId,
    size: Studio.get(initialId).defaultSize,
    deliveryFormat: Studio.get(initialId).defaultFormat,
    frameColor: 'natural',
    paperType: 'fine-art',
    view: 'artwork', // 'artwork' | 'room' | 'product'
    country: 'US',
    coupon: (window.PrintCampaign?.coupon?.() || params.get('code') || '').trim().toUpperCase(),
    quote: null,
    quoting: false,
    submitting: false,
    quoteSeq: 0,
    previewSeq: 0,
  };

  function money(cents) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
  }

  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function currentEdition() {
    return Studio.get(state.editionId);
  }

  function normalizeState() {
    const ed = currentEdition();
    if (!ed.sizes[state.size]) state.size = ed.defaultSize;
    const sizeSpec = ed.sizes[state.size];
    if (!sizeSpec.formats[state.deliveryFormat]) {
      state.deliveryFormat = sizeSpec.formats.print ? 'print' : 'framed';
    }
    const fmtSpec = sizeSpec.formats[state.deliveryFormat];
    if (state.deliveryFormat === 'framed') {
      if (!fmtSpec.colors.includes(state.frameColor)) state.frameColor = fmtSpec.colors[0];
      state.paperType = 'fine-art';
    } else {
      if (state.paperType === 'cotton' && !fmtSpec.cottonCents) state.paperType = 'fine-art';
    }
  }

  async function renderPreview() {
    const seq = ++state.previewSeq;
    const ed = currentEdition();
    const sizeSpec = ed.sizes[state.size];
    const imgEl = $('studio-img');

    for (const btn of document.querySelectorAll('.studio-view-btn')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.view === state.view));
    }

    $('studio-lightbox-img').src = ed.preview;
    $('studio-lightbox-img').alt = ed.title;
    $('studio-stage-caption').textContent =
      state.deliveryFormat === 'framed'
        ? `${sizeSpec.label} · Classic ${state.frameColor} wood frame (20 mm profile) · Acrylic glazing`
        : `${sizeSpec.label} · ${state.paperType === 'cotton' ? 'Hahnemühle Photo Rag 308 gsm' : 'Enhanced Matte Art 200 gsm'}`;

    if (state.view === 'artwork' || !window.PrintProductPreview) {
      imgEl.src = ed.preview;
      imgEl.alt = ed.title;
      return;
    }

    try {
      const rendered = await window.PrintProductPreview.render(
        ed.preview,
        { size: state.size, deliveryFormat: state.deliveryFormat, frameColor: state.frameColor, theme: ed.id },
        ed.paperBg,
        state.view
      );
      if (seq !== state.previewSeq) return;
      imgEl.src = rendered.src;
      imgEl.alt = rendered.alt || ed.title;
    } catch {
      if (seq !== state.previewSeq) return;
      imgEl.src = ed.preview;
      imgEl.alt = ed.title;
    }
  }

  function renderSwitcher() {
    const wrap = $('studio-switcher');
    wrap.innerHTML = '';
    for (const ed of Studio.list()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-pill';
      btn.textContent = ed.shortTitle;
      btn.setAttribute('aria-pressed', String(ed.id === state.editionId));
      btn.addEventListener('click', () => {
        if (state.editionId === ed.id) return;
        state.editionId = ed.id;
        state.size = ed.defaultSize;
        state.deliveryFormat = ed.defaultFormat;
        const url = new URL(window.location.href);
        url.searchParams.set('edition', ed.id);
        window.history.replaceState({}, '', url);
        window.PrintAds?.product(ed.city, ed.id);
        renderAll();
      });
      wrap.appendChild(btn);
    }
  }

  function renderControls() {
    normalizeState();
    const ed = currentEdition();
    const sizeSpec = ed.sizes[state.size];

    document.title = `${ed.title} · Pathfindr Prints`;
    $('studio-region').textContent = ed.region;
    $('studio-title').textContent = ed.title;
    $('studio-desc').textContent = ed.description;
    $('studio-source').textContent = ed.sourceNote;
    $('studio-fit-note').textContent = sizeSpec.fitNote;

    // Size choices
    const sizeWrap = $('size-choices');
    sizeWrap.innerHTML = '';
    for (const [sizeKey, spec] of Object.entries(ed.sizes)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-choice';
      btn.textContent = spec.label;
      btn.setAttribute('aria-pressed', String(sizeKey === state.size));
      btn.addEventListener('click', () => {
        state.size = sizeKey;
        renderAll();
      });
      sizeWrap.appendChild(btn);
    }

    // Format choices
    const fmtWrap = $('format-choices');
    fmtWrap.innerHTML = '';
    const availableFormats = [['print', 'Unframed art print'], ['framed', 'Classic framed']].filter(([k]) => Boolean(sizeSpec.formats[k]));
    for (const [fmtKey, label] of availableFormats) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-choice';
      btn.textContent = label;
      btn.setAttribute('aria-pressed', String(fmtKey === state.deliveryFormat));
      btn.addEventListener('click', () => {
        state.deliveryFormat = fmtKey;
        if (fmtKey === 'framed' && state.view === 'artwork') state.view = 'room';
        renderAll();
      });
      fmtWrap.appendChild(btn);
    }

    // Frame color OR paper type
    const frameField = $('frame-field');
    const paperField = $('paper-field');
    if (state.deliveryFormat === 'framed') {
      frameField.hidden = false;
      paperField.hidden = true;
      const colorWrap = $('color-choices');
      colorWrap.innerHTML = '';
      for (const color of sizeSpec.formats.framed.colors) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'studio-choice';
        btn.setAttribute('aria-pressed', String(color === state.frameColor));
        btn.innerHTML = `<span class="swatch ${color}" aria-hidden="true"></span>${color[0].toUpperCase() + color.slice(1)}`;
        btn.addEventListener('click', () => {
          state.frameColor = color;
          if (state.view === 'artwork') state.view = 'room';
          renderAll();
        });
        colorWrap.appendChild(btn);
      }
    } else {
      frameField.hidden = true;
      const hasCotton = Boolean(sizeSpec.formats.print.cottonCents);
      paperField.hidden = !hasCotton;
      if (hasCotton) {
        const paperWrap = $('paper-choices');
        paperWrap.innerHTML = '';
        for (const [key, label] of [['fine-art', 'Fine art matte (200 gsm)'], ['cotton', 'Cotton rag (+$30 · 308 gsm)']]) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'studio-choice';
          btn.textContent = label;
          btn.setAttribute('aria-pressed', String(key === state.paperType));
          btn.addEventListener('click', () => {
            state.paperType = key;
            renderAll();
          });
          paperWrap.appendChild(btn);
        }
      }
    }

    $('coupon-input').value = state.coupon;
    $('country-select').value = state.country;
    renderTopPrice();
    if (window.PrintProductPreview) {
      window.PrintProductPreview.preload({ deliveryFormat: state.deliveryFormat, frameColor: state.frameColor });
    }
    renderPreview();
  }

  function renderTopPrice() {
    const el = $('studio-top-price');
    if (!el) return;
    const ed = currentEdition();
    const sizeSpec = ed.sizes[state.size];
    const fmtSpec = sizeSpec.formats[state.deliveryFormat];
    const fmtLabel = state.deliveryFormat === 'framed'
      ? `Classic ${state.frameColor} frame`
      : state.paperType === 'cotton' ? 'Cotton rag art print' : 'Unframed art print';

    if (state.quote) {
      const reg = state.quote.item + (state.quote.discount || 0);
      const shipNote = state.quote.shipping === 0 ? 'US shipping included' : `+ ${money(state.quote.shipping)} shipping`;
      const codeNote = state.quote.discount ? ` · ${state.quote.coupon} applied` : '';
      el.innerHTML = `${money(state.quote.total)}${state.quote.discount ? `<span class="price-strike">${money(reg + (state.quote.shipping || 0))}</span>` : ''}<span class="price-sub">${sizeSpec.label} · ${fmtLabel} · ${shipNote}${codeNote}</span>`;
      return;
    }

    const baseCents = state.deliveryFormat === 'framed'
      ? fmtSpec.minimumCents
      : (state.paperType === 'cotton' && fmtSpec.cottonCents ? fmtSpec.cottonCents : fmtSpec.fineArtCents);
    if (typeof baseCents === 'number') {
      const hasMahalo = state.coupon === 'MAHALO20';
      const displayCents = hasMahalo ? Math.round(baseCents * 0.8) : baseCents;
      const prefix = state.deliveryFormat === 'framed' ? 'from ' : '';
      const shipNote = state.deliveryFormat === 'print' && state.country === 'US' ? 'US shipping included' : 'Delivery calculated below';
      el.innerHTML = `${prefix}${money(displayCents)}${hasMahalo ? `<span class="price-strike">${money(baseCents)}</span>` : ''}<span class="price-sub">${sizeSpec.label} · ${fmtLabel} · ${shipNote}${hasMahalo ? ' · MAHALO20' : ''}</span>`;
    } else {
      el.textContent = 'Calculating price…';
    }
  }

  function updateBuyState() {
    const btn = $('studio-buy');
    const checked = $('proof-check').checked;
    const ready = Boolean(state.quote) && !state.quoting && !state.submitting && checked;
    btn.disabled = !ready;
    btn.textContent = state.submitting
      ? 'Opening secure checkout…'
      : state.quoting
      ? 'Checking live print quote…'
      : state.quote
      ? `Continue to checkout · ${money(state.quote.total)}`
      : 'Continue to checkout';
    const hint = $('studio-confirm-hint');
    if (hint) {
      hint.hidden = !(Boolean(state.quote) && !state.quoting && !state.submitting && !checked);
    }
  }

  async function refreshQuote() {
    const seq = ++state.quoteSeq;
    state.quoting = true;
    state.quote = null;
    renderTopPrice();
    $('studio-error').textContent = '';
    $('quote-item').textContent = '…';
    $('quote-ship').textContent = '…';
    $('quote-total').textContent = 'Calculating…';
    $('quote-discount-row').hidden = true;
    updateBuyState();

    try {
      const res = await fetch('/api/prints?action=quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studioEdition: state.editionId,
          city: currentEdition().city,
          size: state.size,
          country: state.country,
          deliveryFormat: state.deliveryFormat,
          frameColor: state.frameColor,
          paperType: state.paperType,
          coupon: state.coupon || undefined,
        }),
      });
      const data = await res.json();
      if (seq !== state.quoteSeq) return;
      if (!res.ok) throw new Error(data.error || 'Could not calculate live quote.');
      state.quote = data;
      $('quote-item').textContent = money(data.item + (data.discount || 0));
      if (data.discount) {
        $('quote-discount-row').hidden = false;
        $('quote-discount-label').textContent = `Code ${data.coupon}`;
        $('quote-discount').textContent = `−${money(data.discount)}`;
      } else {
        $('quote-discount-row').hidden = true;
      }
      $('quote-ship').textContent = data.shipping === 0 ? 'Included (US)' : money(data.shipping);
      $('quote-total').textContent = money(data.total);
      renderTopPrice();
    } catch (err) {
      if (seq !== state.quoteSeq) return;
      $('studio-error').textContent = err.message || 'Could not fetch live quote.';
      $('quote-total').textContent = 'Unavailable';
    } finally {
      if (seq === state.quoteSeq) {
        state.quoting = false;
        updateBuyState();
      }
    }
  }

  async function startCheckout() {
    if (!state.quote || state.submitting || !$('proof-check').checked) return;
    state.submitting = true;
    $('studio-error').textContent = '';
    updateBuyState();
    const utmCampaign = window.PrintCampaign?.attribution?.().utm_campaign || window.PrintAds?.attribution?.().utm_campaign || '';
    window.PrintCampaign?.send('reached_checkout', { edition: state.editionId, size: state.size, format: state.deliveryFormat });
    window.va?.('event', 'print_checkout_start', { island: currentEdition().city, edition: state.editionId, size: state.size, format: state.deliveryFormat, utm_campaign: utmCampaign });
    try {
      const res = await fetch('/api/prints?action=checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studioEdition: state.editionId,
          size: state.size,
          deliveryFormat: state.deliveryFormat,
          frameColor: state.frameColor,
          paperType: state.paperType,
          country: state.country,
          coupon: state.coupon || undefined,
          proofApproved: true,
          requestId: uuid(),
          attribution: { ...(window.PrintCampaign?.attribution?.() || {}), ...(window.PrintAds?.attribution?.() || {}) },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Checkout could not be started.');
      window.PrintAds?.checkout();
      window.location.assign(data.url);
    } catch (err) {
      $('studio-error').textContent = err.message || 'Checkout could not be started.';
      state.submitting = false;
      updateBuyState();
    }
  }

  function renderAll() {
    renderSwitcher();
    renderControls();
    refreshQuote();
  }

  document.addEventListener('DOMContentLoaded', () => {
    for (const btn of document.querySelectorAll('.studio-view-btn')) {
      btn.addEventListener('click', () => {
        state.view = btn.dataset.view;
        renderPreview();
      });
    }
    $('country-select').addEventListener('change', (e) => {
      state.country = e.target.value;
      refreshQuote();
    });
    $('coupon-apply').addEventListener('click', () => {
      state.coupon = $('coupon-input').value.trim().toUpperCase();
      refreshQuote();
    });
    $('coupon-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        state.coupon = $('coupon-input').value.trim().toUpperCase();
        refreshQuote();
      }
    });
    $('proof-check').addEventListener('change', updateBuyState);
    $('studio-buy').addEventListener('click', startCheckout);

    const openZoom = () => { $('studio-lightbox').hidden = false; };
    const closeZoom = () => { $('studio-lightbox').hidden = true; };
    $('studio-media-wrap').addEventListener('click', openZoom);
    $('studio-zoom-btn').addEventListener('click', openZoom);
    $('studio-lightbox-close').addEventListener('click', closeZoom);
    $('studio-lightbox').addEventListener('click', (e) => { if (e.target === $('studio-lightbox')) closeZoom(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeZoom(); });

    renderAll();
    const initialEd = currentEdition();
    window.PrintAds?.product(initialEd.city, initialEd.id);
    window.va?.('event', 'print_studio_open', { edition: initialEd.id, utm_campaign: window.PrintCampaign?.attribution?.().utm_campaign || window.PrintAds?.attribution?.().utm_campaign || '' });
  });
})();
