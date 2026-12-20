(function () {
  'use strict';
  const Studio = window.PrintStudioEditions;
  if (!Studio) return;

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(window.location.search);
  const initialId = Studio.get(params.get('edition')) ? params.get('edition') : 'maui-1942-geology';

  const PERCENT_COUPONS = new Set(['MAHALO20', 'AQUAADVENTURE']);
  const urlCoupon = (params.get('code') || '').trim().toUpperCase();

  const initialEdition = Studio.get(initialId);
  const urlSize = (params.get('size') || '').trim().toLowerCase();
  const urlFormat = (params.get('format') || '').trim().toLowerCase();

  const state = {
    editionId: initialId,
    size: initialEdition.sizes[urlSize] ? urlSize : initialEdition.defaultSize,
    deliveryFormat: ['print', 'framed', 'digital'].includes(urlFormat) ? urlFormat : initialEdition.defaultFormat,
    frameColor: 'natural',
    paperType: 'fine-art',
    view: 'gallery', // 'gallery' | 'room' | 'product'
    galleryIndex: 0,
    lightboxIndex: null,
    country: 'US',
    coupon: PERCENT_COUPONS.has(urlCoupon) ? '' : urlCoupon,
    quote: null,
    quoting: false,
    submitting: false,
    quoteSeq: 0,
    previewSeq: 0,
    lightboxOpenedAt: 0,
    lightboxSteps: 0,
  };

  function emit(name, data = {}, opts = {}) {
    window.PathfindrTelemetry?.track(name, { edition: state.editionId, size: state.size, format: state.deliveryFormat, ...data }, opts);
  }
  function markCustomize() {
    window.PrintAds?.customize({ value: state.quote ? state.quote.total / 100 : undefined });
  }

  function isFreeExpressUnframed() {
    return state.country === 'US' && state.deliveryFormat === 'print';
  }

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
      state.deliveryFormat = sizeSpec.formats.print ? 'print' : sizeSpec.formats.framed ? 'framed' : 'digital';
    }
    const fmtSpec = sizeSpec.formats[state.deliveryFormat];
    if (state.deliveryFormat === 'framed') {
      if (!fmtSpec.colors.includes(state.frameColor)) state.frameColor = fmtSpec.colors[0];
      state.paperType = 'fine-art';
    } else if (state.deliveryFormat === 'print') {
      if (state.paperType === 'cotton' && !fmtSpec.cottonCents) state.paperType = 'fine-art';
    } else {
      state.paperType = 'fine-art';
    }
  }

  const preloadedUrls = new Set();
  const customFrameRoomCache = new Map();

  function preloadUrl(url) {
    if (!url || preloadedUrls.has(url)) return;
    preloadedUrls.add(url);
    const img = new Image();
    img.src = url;
  }

  function needsLiveFramedRoom(sizeSpec) {
    return state.deliveryFormat === 'framed' && Boolean(sizeSpec?.formats?.framed) && state.frameColor !== 'natural';
  }

  function customFrameRoomKey(ed) {
    return `${ed.id}|${state.size}|${state.frameColor}`;
  }

  function editionGallery(ed) {
    const isDigital = state.deliveryFormat === 'digital';
    const activeSizeKey = isDigital ? (ed.digitalSize || ed.defaultSize) : state.size;
    const sizeSpec = ed.sizes[activeSizeKey] || ed.sizes[ed.defaultSize];
    if (Array.isArray(ed.gallery) && ed.gallery.length > 0) {
      return ed.gallery.map((shot, idx) => {
        if (idx === 0 && shot.kind === 'room' && sizeSpec?.roomMockup) {
          if (isDigital) {
            return {
              ...shot,
              src: sizeSpec.roomMockupUnframed || sizeSpec.roomMockup,
              title: `${ed.shortTitle} · Digital download (${sizeSpec.width.toLocaleString('en-US')} × ${sizeSpec.height.toLocaleString('en-US')} px)`,
              caption: `Unframed reference scale (${Studio.sizeLabel(activeSizeKey)}) above an 84 in (7 ft) sofa. Instant 300 DPI digital file.`,
            };
          }
          if (state.deliveryFormat === 'framed' && sizeSpec.formats?.framed) {
            const cachedSrc = needsLiveFramedRoom(sizeSpec) ? customFrameRoomCache.get(customFrameRoomKey(ed)) : null;
            return {
              ...shot,
              src: cachedSrc || sizeSpec.roomMockup,
              liveRoomFrame: needsLiveFramedRoom(sizeSpec),
              title: `${ed.shortTitle} · ${sizeSpec.label}`,
              caption: `Classic ${state.frameColor} wood frame (20 mm profile) shown to true scale above an 84 in (7 ft) sofa.`,
            };
          }
          const paperLabel = state.paperType === 'cotton' ? 'Hahnemühle Photo Rag 308 gsm' : 'Enhanced Matte Art 200 gsm';
          return {
            ...shot,
            src: sizeSpec.roomMockupUnframed || sizeSpec.roomMockup,
            title: `${ed.shortTitle} · ${sizeSpec.label}`,
            caption: `Unframed ${paperLabel} print shown to true scale above an 84 in (7 ft) sofa.`,
          };
        }
        return shot;
      });
    }
    return [{ id: 'overview', kind: 'overview', thumbLabel: 'Full plate', src: ed.preview, title: ed.title, caption: ed.subtitle || '' }];
  }

  function renderThumbs(ed) {
    const wrap = $('studio-thumbs');
    if (!wrap) return;
    const shots = editionGallery(ed);
    if (state.galleryIndex >= shots.length) state.galleryIndex = 0;
    wrap.dataset.count = String(shots.length);
    wrap.innerHTML = '';
    shots.forEach((shot, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-thumb';
      btn.dataset.shotId = shot.id || String(i);
      const active = state.view === 'gallery' && state.galleryIndex === i;
      btn.setAttribute('aria-pressed', String(active));
      btn.setAttribute('aria-label', `${shot.thumbLabel || shot.title} (${i + 1} of ${shots.length})`);
      btn.innerHTML = `<img src="${shot.src}" alt="${shot.title}" loading="lazy" draggable="false"><span>${shot.thumbLabel || `Photo ${i + 1}`}</span>`;
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        state.view = 'gallery';
        state.galleryIndex = i;
        emit('studio_gallery_step', { method: 'thumb', shot_index: i, shot_id: shot.id || String(i), shot_label: shot.thumbLabel || shot.title, total_shots: shots.length }, { funnelStep: 'interacted_product' });
        markCustomize();
        renderPreview();
      });
      wrap.appendChild(btn);
    });
  }

  function stepGallery(delta, method = 'arrow') {
    const shots = editionGallery(currentEdition());
    if (shots.length < 2) return;
    state.view = 'gallery';
    state.galleryIndex = (state.galleryIndex + delta + shots.length) % shots.length;
    const shot = shots[state.galleryIndex];
    emit('studio_gallery_step', { method, direction: delta > 0 ? 'next' : 'prev', shot_index: state.galleryIndex, shot_id: shot?.id || String(state.galleryIndex), shot_label: shot?.thumbLabel || shot?.title || '', total_shots: shots.length }, { funnelStep: 'interacted_product' });
    markCustomize();
    renderPreview();
  }

  async function renderPreview() {
    const seq = ++state.previewSeq;
    const ed = currentEdition();
    const sizeSpec = ed.sizes[state.size];
    const shots = editionGallery(ed);
    if (state.galleryIndex >= shots.length) state.galleryIndex = 0;
    const activeShot = shots[state.galleryIndex];
    const imgEl = $('studio-img');

    for (const btn of document.querySelectorAll('.studio-view-btn')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.view === state.view));
    }

    renderThumbs(ed);

    const isGallery = state.view === 'gallery';
    const prevBtn = $('studio-prev');
    const nextBtn = $('studio-next');
    const counter = $('studio-counter');
    if (prevBtn) prevBtn.hidden = !isGallery || shots.length < 2;
    if (nextBtn) nextBtn.hidden = !isGallery || shots.length < 2;
    if (counter) {
      counter.hidden = !isGallery || shots.length < 2;
      counter.textContent = `${state.galleryIndex + 1} / ${shots.length}`;
    }

    const syncCustomFrameThumb = async () => {
      if (!window.PrintProductPreview || !needsLiveFramedRoom(sizeSpec)) return null;
      const cacheKey = customFrameRoomKey(ed);
      let src = customFrameRoomCache.get(cacheKey);
      if (!src) {
        try {
          const renderedRoom = await window.PrintProductPreview.render(
            ed.preview,
            { size: state.size, deliveryFormat: 'framed', frameColor: state.frameColor, theme: ed.id, roomScene: 'studio' },
            ed.paperBg,
            'room'
          );
          src = renderedRoom.src;
          customFrameRoomCache.set(cacheKey, src);
        } catch {
          return null;
        }
      }
      if (seq !== state.previewSeq) return null;
      const thumbImg = document.querySelector('#studio-thumbs .studio-thumb[data-shot-id="room"] img');
      if (thumbImg && src) thumbImg.src = src;
      if (!$('studio-lightbox').hidden && state.lightboxIndex === 0 && src) {
        $('studio-lightbox-img').src = src;
      }
      return src;
    };

    if (isGallery || !window.PrintProductPreview) {
      if (activeShot.liveRoomFrame && window.PrintProductPreview) {
        $('studio-stage-caption').textContent = activeShot.caption
          ? `${activeShot.title} · ${activeShot.caption}`
          : activeShot.title || ed.title;
        const customSrc = await syncCustomFrameThumb();
        if (seq !== state.previewSeq) return;
        imgEl.src = customSrc || activeShot.src;
        imgEl.alt = activeShot.title || ed.title;
        return;
      }
      imgEl.src = activeShot.src;
      imgEl.alt = activeShot.title || ed.title;
      $('studio-stage-caption').textContent = activeShot.caption
        ? `${activeShot.title} · ${activeShot.caption}`
        : activeShot.title || ed.title;
      if (needsLiveFramedRoom(sizeSpec)) syncCustomFrameThumb();
      return;
    }

    const isDigital = state.deliveryFormat === 'digital';
    const displaySizeSpec = isDigital ? ed.sizes[ed.digitalSize || ed.defaultSize] : sizeSpec;
    const scaleSuffix = state.view === 'room' ? ' · True scale above an 84 in (7 ft) sofa' : '';
    $('studio-stage-caption').textContent =
      isDigital
        ? `Digital download · ${displaySizeSpec.width.toLocaleString('en-US')} × ${displaySizeSpec.height.toLocaleString('en-US')} px (300 DPI master)`
        : state.deliveryFormat === 'framed'
        ? `${sizeSpec.label} · Classic ${state.frameColor} wood frame (20 mm profile) · Acrylic glazing${scaleSuffix}`
        : `${sizeSpec.label} · ${state.paperType === 'cotton' ? 'Hahnemühle Photo Rag 308 gsm' : 'Enhanced Matte Art 200 gsm'}${scaleSuffix}`;

    const renderStart = performance.now ? performance.now() : Date.now();
    try {
      if (state.view === 'room' && needsLiveFramedRoom(sizeSpec)) {
        const customSrc = await syncCustomFrameThumb();
        if (seq !== state.previewSeq) return;
        if (customSrc) {
          imgEl.src = customSrc;
          imgEl.alt = `${state.frameColor} framed print product preview`;
          emit('studio_preview_rendered', { view: state.view, frame_color: state.frameColor, paper_type: state.paperType, render_ms: Math.round((performance.now ? performance.now() : Date.now()) - renderStart) });
          return;
        }
      } else if (needsLiveFramedRoom(sizeSpec)) {
        syncCustomFrameThumb();
      }
      const rendered = await window.PrintProductPreview.render(
        ed.preview,
        { size: isDigital ? (ed.digitalSize || ed.defaultSize) : state.size, deliveryFormat: isDigital ? 'print' : state.deliveryFormat, frameColor: state.frameColor, theme: ed.id, roomScene: 'studio' },
        ed.paperBg,
        state.view
      );
      if (seq !== state.previewSeq) return;
      imgEl.src = rendered.src;
      imgEl.alt = rendered.alt || ed.title;
      emit('studio_preview_rendered', { view: state.view, frame_color: state.frameColor, paper_type: state.paperType, render_ms: Math.round((performance.now ? performance.now() : Date.now()) - renderStart) });
    } catch {
      if (seq !== state.previewSeq) return;
      imgEl.src = activeShot.src;
      imgEl.alt = activeShot.title || ed.title;
    }
  }

  function openLightbox(src, alt, caption, galleryIdx = null, trigger = null) {
    const wasHidden = $('studio-lightbox').hidden;
    state.lightboxIndex = typeof galleryIdx === 'number' ? galleryIdx : null;
    $('studio-lightbox-img').src = src;
    $('studio-lightbox-img').alt = alt || '';
    const lbCap = $('studio-lightbox-caption');
    if (lbCap) {
      lbCap.textContent = caption || '';
      lbCap.hidden = !caption;
    }
    const shots = editionGallery(currentEdition());
    const showNav = state.lightboxIndex !== null && shots.length > 1;
    if ($('studio-lightbox-prev')) $('studio-lightbox-prev').hidden = !showNav;
    if ($('studio-lightbox-next')) $('studio-lightbox-next').hidden = !showNav;
    $('studio-lightbox').hidden = false;
    if (wasHidden) {
      state.lightboxOpenedAt = Date.now();
      state.lightboxSteps = 0;
      const activeShot = state.lightboxIndex !== null ? shots[state.lightboxIndex] : null;
      emit('studio_lightbox_open', { trigger: trigger || 'click', view: state.view, shot_index: state.lightboxIndex, shot_id: activeShot?.id || null }, { funnelStep: 'interacted_product' });
      markCustomize();
    }
  }

  function stepLightbox(delta) {
    if (state.lightboxIndex === null) return;
    const shots = editionGallery(currentEdition());
    if (shots.length < 2) return;
    const nextIdx = (state.lightboxIndex + delta + shots.length) % shots.length;
    state.galleryIndex = nextIdx;
    state.view = 'gallery';
    state.lightboxSteps += 1;
    const shot = shots[nextIdx];
    emit('studio_lightbox_step', { direction: delta > 0 ? 'next' : 'prev', shot_index: nextIdx, shot_id: shot?.id || String(nextIdx) });
    renderPreview();
    openLightbox(shot.src, shot.title, shot.caption ? `${shot.title} · ${shot.caption}` : shot.title, nextIdx);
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
        const fromEdition = state.editionId;
        state.editionId = ed.id;
        state.size = ed.defaultSize;
        state.deliveryFormat = ed.defaultFormat;
        state.view = 'gallery';
        state.galleryIndex = 0;
        const url = new URL(window.location.href);
        url.searchParams.set('edition', ed.id);
        window.history.replaceState({}, '', url);
        window.PrintAds?.product(ed.city, ed.id);
        emit('studio_edition_switch', { from_edition: fromEdition, to_edition: ed.id }, { funnelStep: 'interacted_product' });
            renderAll();
      });
      wrap.appendChild(btn);
    }
  }

  function renderControls() {
    normalizeState();
    const ed = currentEdition();
    const sizeSpec = ed.sizes[state.size];

    const isDigital = state.deliveryFormat === 'digital';
    const digitalMasterSpec = ed.sizes[ed.digitalSize || ed.defaultSize] || sizeSpec;

    document.title = `${ed.title} · Pathfindr Prints`;
    $('studio-region').textContent = ed.region;
    $('studio-title').textContent = ed.title;
    $('studio-desc').textContent = ed.description;
    $('studio-source').textContent = ed.sourceNote;
    $('studio-fit-note').textContent = isDigital
      ? `Full-resolution 300 DPI digital file (${digitalMasterSpec.width.toLocaleString('en-US')} × ${digitalMasterSpec.height.toLocaleString('en-US')} px JPG). Instant download after checkout. Personal use.`
      : sizeSpec.fitNote;

    // Size choices (hidden when Digital download is active)
    const sizeField = $('studio-config');
    const sizeWrap = $('size-choices');
    sizeWrap.innerHTML = '';
    if (sizeField) sizeField.hidden = isDigital;
    for (const [sizeKey, spec] of Object.entries(ed.sizes)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-choice';
      const priceHint = spec.formats.print?.fineArtCents ? ` · $${Math.round(spec.formats.print.fineArtCents / 100)}` : '';
      btn.textContent = `${spec.label}${priceHint}`;
      btn.setAttribute('aria-pressed', String(sizeKey === state.size));
      btn.addEventListener('click', () => {
        if (state.size === sizeKey) return;
        const prev = state.size;
        state.size = sizeKey;
        if (state.view === 'gallery') state.galleryIndex = 0;
        emit('studio_config_change', { field: 'size', from: prev, to: sizeKey }, { funnelStep: 'configured_product' });
        markCustomize();
            renderAll();
      });
      sizeWrap.appendChild(btn);
    }

    // Format choices
    const fmtWrap = $('format-choices');
    fmtWrap.innerHTML = '';
    const digitalPriceHint = sizeSpec.formats.digital?.retailCents ? ` ($${Math.round(sizeSpec.formats.digital.retailCents / 100)})` : '';
    const availableFormats = [
      ['print', 'Unframed art print'],
      ['framed', 'Classic framed'],
      ['digital', `Digital download${digitalPriceHint}`],
    ].filter(([k]) => Boolean(sizeSpec.formats[k]));
    for (const [fmtKey, label] of availableFormats) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-choice';
      btn.textContent = label;
      btn.setAttribute('aria-pressed', String(fmtKey === state.deliveryFormat));
      btn.addEventListener('click', () => {
        if (state.deliveryFormat === fmtKey) return;
        const prev = state.deliveryFormat;
        state.deliveryFormat = fmtKey;
        if (state.view === 'gallery') {
          if (fmtKey === 'digital') {
            const shotsNow = editionGallery(ed);
            const ovIdx = shotsNow.findIndex((s) => s.id === 'overview');
            state.galleryIndex = ovIdx >= 0 ? ovIdx : 0;
          } else {
            state.galleryIndex = 0;
          }
        }
        emit('studio_config_change', { field: 'format', from: prev, to: fmtKey }, { funnelStep: 'configured_product' });
        markCustomize();
            renderAll();
      });
      fmtWrap.appendChild(btn);
    }

    const digitalNote = $('studio-digital-note');
    if (digitalNote) {
      digitalNote.hidden = !isDigital;
      digitalNote.textContent = `Full-resolution 300 DPI digital file (${digitalMasterSpec.width.toLocaleString('en-US')} × ${digitalMasterSpec.height.toLocaleString('en-US')} px JPG). Instant download after checkout. Personal use.`;
    }
    const countryField = $('country-field');
    if (countryField) countryField.hidden = isDigital;

    // Frame color OR paper type
    const frameField = $('frame-field');
    const paperField = $('paper-field');
    if (isDigital) {
      frameField.hidden = true;
      paperField.hidden = true;
    } else if (state.deliveryFormat === 'framed') {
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
          if (state.frameColor === color) return;
          const prev = state.frameColor;
          state.frameColor = color;
          if (state.view === 'gallery') state.galleryIndex = 0;
          emit('studio_config_change', { field: 'frame_color', from: prev, to: color }, { funnelStep: 'configured_product' });
          markCustomize();
                renderAll();
        });
        colorWrap.appendChild(btn);
      }
    } else {
      frameField.hidden = true;
      const hasCotton = Boolean(sizeSpec.formats.print.cottonCents);
      paperField.hidden = !hasCotton;
      if (hasCotton) {
        const cottonDelta = Math.round((sizeSpec.formats.print.cottonCents - sizeSpec.formats.print.fineArtCents) / 100);
        const paperWrap = $('paper-choices');
        paperWrap.innerHTML = '';
        for (const [key, label] of [['fine-art', 'Fine art matte (200 gsm)'], ['cotton', `Cotton rag (+$${cottonDelta} · 308 gsm)`]]) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'studio-choice';
          btn.textContent = label;
          btn.setAttribute('aria-pressed', String(key === state.paperType));
          btn.addEventListener('click', () => {
            if (state.paperType === key) return;
            const prev = state.paperType;
            state.paperType = key;
            emit('studio_config_change', { field: 'paper_type', from: prev, to: key }, { funnelStep: 'configured_product' });
            markCustomize();
                    renderAll();
          });
          paperWrap.appendChild(btn);
        }
      }
    }

    const productViewBtn = document.querySelector('.studio-view-btn[data-view="product"]');
    if (productViewBtn) {
      productViewBtn.textContent = state.deliveryFormat === 'framed' ? 'Print & frame' : 'Print view';
    }
    $('coupon-input').value = state.coupon;
    $('country-select').value = state.country;
    renderTopPrice();
    if (window.PrintProductPreview) {
      window.PrintProductPreview.preload({ size: state.size, deliveryFormat: state.deliveryFormat, frameColor: state.frameColor, roomScene: 'studio' });
      if (state.deliveryFormat === 'framed' && sizeSpec.formats?.framed) {
        for (const c of sizeSpec.formats.framed.colors) {
          window.PrintProductPreview.preload({ size: state.size, deliveryFormat: 'framed', frameColor: c, roomScene: 'studio' });
        }
      }
    }
    for (const spec of Object.values(ed.sizes)) {
      preloadUrl(spec.roomMockup);
      preloadUrl(spec.roomMockupUnframed);
    }
    renderPreview();
  }

  function renderTopPrice() {
    const el = $('studio-top-price');
    if (!el) return;
    const ed = currentEdition();
    const sizeSpec = ed.sizes[state.size];
    const fmtSpec = sizeSpec.formats[state.deliveryFormat];
    const isDigital = state.deliveryFormat === 'digital';
    const fmtLabel = isDigital
      ? '300 DPI digital file'
      : state.deliveryFormat === 'framed'
      ? `Classic ${state.frameColor} frame`
      : state.paperType === 'cotton' ? 'Cotton rag art print' : 'Unframed art print';

    if (state.quote) {
      const reg = state.quote.item + (state.quote.discount || 0);
      const shipNote = isDigital
        ? 'Instant download'
        : state.quote.shipping === 0
        ? (state.country === 'US' ? 'Holiday US delivery included' : 'Shipping included')
        : `+ ${money(state.quote.shipping)} shipping`;
      const codeNote = state.quote.discount ? ` · ${state.quote.coupon} applied` : '';
      const sizeBit = isDigital ? 'Digital download' : sizeSpec.label;
      el.innerHTML = `${money(state.quote.total)}${state.quote.discount ? `<span class="price-strike">${money(reg + (state.quote.shipping || 0))}</span>` : ''}<span class="price-sub">${sizeBit} · ${fmtLabel} · ${shipNote}${codeNote}</span>`;
      return;
    }

    const baseCents = isDigital
      ? fmtSpec.retailCents
      : state.deliveryFormat === 'framed'
      ? fmtSpec.minimumCents
      : (state.paperType === 'cotton' && fmtSpec.cottonCents ? fmtSpec.cottonCents : fmtSpec.fineArtCents);
    if (typeof baseCents === 'number') {
      const hasMahalo = state.coupon === 'MAHALO20' && !isFreeExpressUnframed();
      const displayCents = hasMahalo ? Math.round(baseCents * 0.8) : baseCents;
      const prefix = state.deliveryFormat === 'framed' ? 'from ' : '';
      const shipNote = isDigital ? 'Instant download' : state.deliveryFormat === 'print' && state.country === 'US' ? 'Holiday US delivery included' : 'Delivery shown below';
      const sizeBit = isDigital ? 'Digital download' : sizeSpec.label;
      el.innerHTML = `${prefix}${money(displayCents)}${hasMahalo ? `<span class="price-strike">${money(baseCents)}</span>` : ''}<span class="price-sub">${sizeBit} · ${fmtLabel} · ${shipNote}${hasMahalo ? ' · MAHALO20' : ''}</span>`;
    } else {
      el.textContent = 'Calculating price…';
    }
  }

  function updateBuyState() {
    const btn = $('studio-buy');
    const proofEl = $('proof-check');
    const checked = proofEl ? proofEl.checked : true;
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

  async function refreshQuote(noticeMessage = '') {
    const seq = ++state.quoteSeq;
    let activeNotice = noticeMessage;
    if (isFreeExpressUnframed() && PERCENT_COUPONS.has(state.coupon)) {
      const rejectedCode = state.coupon;
      state.coupon = '';
      if ($('coupon-input')) $('coupon-input').value = '';
      activeNotice = 'Promo codes cannot be combined with Free 3-Day Express Shipping on US unframed Studio prints.';
      emit('studio_coupon_rejected', { coupon: rejectedCode, reason: 'no_stack_free_express' });
    }
    state.quoting = true;
    state.quote = null;
    renderTopPrice();
    $('studio-error').textContent = activeNotice;
    $('quote-item').textContent = '…';
    $('quote-ship').textContent = '…';
    $('quote-total').textContent = 'Calculating…';
    $('quote-discount-row').hidden = true;
    updateBuyState();

    const quoteStart = performance.now ? performance.now() : Date.now();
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
      const latency_ms = Math.round((performance.now ? performance.now() : Date.now()) - quoteStart);
      if (!res.ok) {
        if (state.coupon) emit('studio_coupon_rejected', { coupon: state.coupon, reason: data.error || 'invalid_coupon', latency_ms });
        if (state.coupon && /cannot be combined/i.test(data.error || '')) {
          state.coupon = '';
          if ($('coupon-input')) $('coupon-input').value = '';
          return refreshQuote(data.error);
        }
        throw new Error(data.error || 'Could not calculate live quote.');
      }
      state.quote = data;
      emit('studio_quote_loaded', {
        country: state.country,
        frame_color: state.deliveryFormat === 'framed' ? state.frameColor : null,
        paper_type: state.deliveryFormat === 'print' ? state.paperType : null,
        item_cents: data.item,
        shipping_cents: data.shipping,
        discount_cents: data.discount || 0,
        total_cents: data.total,
        coupon: data.coupon || null,
        latency_ms
      }, { funnelStep: 'viewed_quote' });
      if (data.discount && data.coupon) {
        emit('studio_coupon_applied', { coupon: data.coupon, discount_cents: data.discount });
        window.PrintCampaign?.send('coupon_applied', { coupon: data.coupon });
      }
      const itemLabel = $('quote-item-label');
      if (itemLabel) itemLabel.textContent = state.deliveryFormat === 'digital' ? 'Digital file (300 DPI)' : 'Print';
      $('quote-item').textContent = money(data.item + (data.discount || 0));
      if (data.discount) {
        $('quote-discount-row').hidden = false;
        $('quote-discount-label').textContent = `Code ${data.coupon}`;
        $('quote-discount').textContent = `−${money(data.discount)}`;
      } else {
        $('quote-discount-row').hidden = true;
      }
      const shipLabel = $('quote-ship-label');
      if (shipLabel) {
        shipLabel.textContent = state.deliveryFormat === 'digital'
          ? 'Delivery'
          : data.shipping === 0 && state.country === 'US'
          ? 'Holiday delivery (US)'
          : data.shippingMethod === 'Overnight'
          ? 'Overnight delivery (US)'
          : state.deliveryFormat === 'framed'
          ? 'Framed print delivery'
          : 'Standard delivery';
      }
      $('quote-ship').textContent = state.deliveryFormat === 'digital'
        ? 'Instant download'
        : data.shipping === 0
        ? 'Included (US)'
        : money(data.shipping);
      $('quote-total').textContent = money(data.total);
      renderTopPrice();
    } catch (err) {
      if (seq !== state.quoteSeq) return;
      emit('studio_quote_error', {
        country: state.country,
        coupon: state.coupon || null,
        error: err.message || 'quote_failed',
        latency_ms: Math.round((performance.now ? performance.now() : Date.now()) - quoteStart)
      }, { urgent: true });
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
    const proofEl = $('proof-check');
    if (!state.quote || state.submitting || (proofEl && !proofEl.checked)) return;
    state.submitting = true;
    $('studio-error').textContent = '';
    updateBuyState();
    const utmCampaign = window.PrintCampaign?.attribution?.().utm_campaign || window.PrintAds?.attribution?.().utm_campaign || '';
    const checkoutStart = performance.now ? performance.now() : Date.now();
    const quoteSnapshot = state.quote;
    emit('studio_checkout_click', {
      country: state.country,
      frame_color: state.deliveryFormat === 'framed' ? state.frameColor : null,
      paper_type: state.deliveryFormat === 'print' ? state.paperType : null,
      item_cents: quoteSnapshot.item,
      shipping_cents: quoteSnapshot.shipping,
      total_cents: quoteSnapshot.total,
      coupon: state.coupon || null
    }, { funnelStep: 'started_checkout', urgent: true });
    window.PrintCampaign?.send('reached_checkout', { edition: state.editionId, size: state.size, format: state.deliveryFormat });
    window.va?.('event', 'print_checkout_start', { island: currentEdition().city, edition: state.editionId, size: state.size, format: state.deliveryFormat, utm_campaign: utmCampaign });
    try {
      const telId = window.PathfindrTelemetry?.identity?.() || {};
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
          attribution: {
            ...(window.PrintCampaign?.attribution?.() || {}),
            ...(window.PrintAds?.attribution?.() || {}),
            pf_sid: telId.pf_sid || undefined,
            pf_vid: telId.pf_vid || undefined,
            channel: telId.channel || undefined
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Checkout could not be started.');
      window.PrintAds?.checkout({ value: quoteSnapshot.total / 100 });
      emit('studio_checkout_redirect', {
        order_id: data.orderId || null,
        total_cents: quoteSnapshot.total,
        latency_ms: Math.round((performance.now ? performance.now() : Date.now()) - checkoutStart)
      }, { funnelStep: 'redirected_stripe', urgent: true, beacon: true });
      window.location.assign(data.url);
    } catch (err) {
      emit('studio_checkout_error', {
        error: err.message || 'checkout_failed',
        latency_ms: Math.round((performance.now ? performance.now() : Date.now()) - checkoutStart)
      }, { urgent: true });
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
        if (state.view === btn.dataset.view) return;
        const prev = state.view;
        state.view = btn.dataset.view;
        emit('studio_preview_mode', { from_view: prev, to_view: state.view }, { funnelStep: 'interacted_product' });
        markCustomize();
        renderPreview();
      });
    }
    $('country-select').addEventListener('change', (e) => {
      const prev = state.country;
      state.country = e.target.value;
      emit('studio_config_change', { field: 'country', from: prev, to: state.country }, { funnelStep: 'configured_product' });
      refreshQuote();
    });
    $('coupon-apply').addEventListener('click', () => {
      state.coupon = $('coupon-input').value.trim().toUpperCase();
      if (state.coupon) emit('studio_coupon_submit', { coupon: state.coupon, trigger: 'button' });
      refreshQuote();
    });
    $('coupon-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        state.coupon = $('coupon-input').value.trim().toUpperCase();
        if (state.coupon) emit('studio_coupon_submit', { coupon: state.coupon, trigger: 'enter' });
        refreshQuote();
      }
    });
    if ($('proof-check')) $('proof-check').addEventListener('change', updateBuyState);
    $('studio-buy').addEventListener('click', startCheckout);

    const openZoom = async (trigger = 'image_click') => {
      const ed = currentEdition();
      const shots = editionGallery(ed);
      if (state.view === 'gallery') {
        const shot = shots[state.galleryIndex] || shots[0];
        let src = shot.src;
        if (shot.liveRoomFrame && window.PrintProductPreview) {
          const cacheKey = customFrameRoomKey(ed);
          let cached = customFrameRoomCache.get(cacheKey);
          if (!cached) {
            try {
              const renderedRoom = await window.PrintProductPreview.render(
                ed.preview,
                { size: state.size, deliveryFormat: 'framed', frameColor: state.frameColor, theme: ed.id, roomScene: 'studio' },
                ed.paperBg,
                'room'
              );
              cached = renderedRoom.src;
              customFrameRoomCache.set(cacheKey, cached);
            } catch {}
          }
          if (cached) src = cached;
        }
        openLightbox(src, shot.title, shot.caption ? `${shot.title} · ${shot.caption}` : shot.title, state.galleryIndex, trigger);
      } else {
        openLightbox($('studio-img').src, $('studio-img').alt, $('studio-stage-caption').textContent, null, trigger);
      }
    };
    const closeZoom = (closeMethod = 'button') => {
      if ($('studio-lightbox').hidden) return;
      $('studio-lightbox').hidden = true;
      const duration_ms = state.lightboxOpenedAt ? Math.max(0, Date.now() - state.lightboxOpenedAt) : 0;
      emit('studio_lightbox_close', { close_method: closeMethod, duration_ms, shots_viewed: state.lightboxSteps + 1 });
      state.lightboxIndex = null;
      state.lightboxOpenedAt = 0;
    };
    if ($('studio-prev')) $('studio-prev').addEventListener('click', (e) => { e.stopPropagation(); stepGallery(-1, 'prev_btn'); });
    if ($('studio-next')) $('studio-next').addEventListener('click', (e) => { e.stopPropagation(); stepGallery(1, 'next_btn'); });
    if ($('studio-lightbox-prev')) $('studio-lightbox-prev').addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(-1); });
    if ($('studio-lightbox-next')) $('studio-lightbox-next').addEventListener('click', (e) => { e.stopPropagation(); stepLightbox(1); });

    // Mobile touch swipe left/right on main gallery stage
    let touchStartX = null;
    let touchStartY = null;
    $('studio-media-wrap').addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    $('studio-media-wrap').addEventListener('touchend', (e) => {
      if (touchStartX === null || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        stepGallery(dx < 0 ? 1 : -1, 'swipe');
      }
    }, { passive: true });

    $('studio-img').addEventListener('contextmenu', (e) => e.preventDefault());
    $('studio-lightbox-img').addEventListener('contextmenu', (e) => e.preventDefault());
    $('studio-media-wrap').addEventListener('click', () => openZoom('image_click'));
    $('studio-zoom-btn').addEventListener('click', () => openZoom('zoom_btn'));
    $('studio-lightbox-close').addEventListener('click', () => closeZoom('button'));
    $('studio-lightbox').addEventListener('click', (e) => { if (e.target === $('studio-lightbox')) closeZoom('backdrop'); });
    document.addEventListener('keydown', (e) => {
      if (!$('studio-lightbox').hidden) {
        if (e.key === 'Escape') closeZoom('escape');
        else if (e.key === 'ArrowLeft') stepLightbox(-1);
        else if (e.key === 'ArrowRight') stepLightbox(1);
      }
    });

    if (state.deliveryFormat === 'digital') {
      const ovIdx = editionGallery(currentEdition()).findIndex((s) => s.id === 'overview');
      if (ovIdx >= 0) state.galleryIndex = ovIdx;
    }
    renderAll();
    const initialEd = currentEdition();
    emit('studio_view', { city: initialEd.city, country: state.country, has_coupon: Boolean(state.coupon) });
    window.PrintAds?.product(initialEd.city, initialEd.id);
    window.va?.('event', 'print_studio_open', { edition: initialEd.id, utm_campaign: window.PrintCampaign?.attribution?.().utm_campaign || window.PrintAds?.attribution?.().utm_campaign || '' });
  });
})();
