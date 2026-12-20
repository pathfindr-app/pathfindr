/* Pathfindr Mobile Map Workshop: 3D LiDAR Vision + Single-Line Plotter + Draggable Layout Boxes */
(function () {
  'use strict';

  // Exact pixel-calibrated projection for maui-lidar-v3_1.jpg (source 2400 x 1600, web 1800 x 1200)
  // Verified directly against printed 6-minute graticule ticks on 2400 x 1600 space:
  //   156°42'W = 248 px .. 155°54'W = 2231 px (2478.75 px/deg; 156°00'W = 1983 px)
  //   21°00'N  = 285 px .. 20°36'N  = 1331 px (2615.0  px/deg; 20°48'N  = 808 px)
  // SVG viewBox crops cleanly to the wide horizontal 3D LiDAR map frame: "48 136 2304 1344"
  const VB = { x: 48, y: 136, w: 2304, h: 1344 };

  const MAUI_PLACES = [
    { id: 'haleakala', label: 'Haleakalā Summit', lat: 20.7098, lon: -156.2526, note: 'Sunrise above the clouds at 10,023 ft.' },
    { id: 'honolua', label: 'Honolua Bay', lat: 21.0152, lon: -156.6391, note: 'Morning swim by the coral heads.' },
    { id: 'hookipa', label: 'Hoʻokipa Beach', lat: 20.9367, lon: -156.3605, note: 'Counted twelve honu on the sand.' },
    { id: 'kaanapali', label: 'Kāʻanapali Beach', lat: 20.9236, lon: -156.6947, note: 'West Maui shoreline running north to Puʻu Kekaʻa.' },
    { id: 'iao', label: 'ʻĪao Valley', lat: 20.8804, lon: -156.5467, note: 'Kūkaʻemoku spire above ʻĪao Stream.' },
    { id: 'wailea', label: 'Wailea Beach', lat: 20.6830, lon: -156.4431, note: 'South Maui path facing Kahoʻolawe.' },
    { id: 'oneloa', label: 'Oneloa Beach', lat: 20.6320, lon: -156.4473, note: 'Mākena golden sand below Puʻu Ōlaʻi.' },
    { id: 'molokini', label: 'Molokini Crater', lat: 20.6307, lon: -156.4967, note: 'Crescent volcanic islet sheltering reef life.' },
    { id: 'waianapanapa', label: 'Waiʻānapanapa', lat: 20.7887, lon: -156.0036, note: 'Paʻiloa black sand cove and lava cliffs.' },
    { id: 'hana', label: 'Hāna Town', lat: 20.7574, lon: -155.9880, note: 'Eastern Maui coast along Hāna Highway.' },
    { id: 'kapalua', label: 'Kapalua Bay', lat: 21.0001, lon: -156.6680, note: 'Sheltered northwest bay framed by two lava points.' },
    { id: 'lahaina', label: 'Lāhainā', lat: 20.8783, lon: -156.6825, note: 'Historic West Maui waterfront.' },
    { id: 'olowalu', label: 'Olowalu Reef', lat: 20.8094, lon: -156.6242, note: 'Ancient coral reef system along West Maui.' },
    { id: 'kihei', label: 'Kalama Park, Kīhei', lat: 20.7315, lon: -156.4531, note: 'South Maui oceanfront park.' },
    { id: 'keanae', label: 'Keʻanae Peninsula', lat: 20.8626, lon: -156.1465, note: 'Lava peninsula with traditional loʻi kalo.' },
    { id: 'paia', label: 'Pāʻia Town', lat: 20.9169, lon: -156.3808, note: 'North shore coastal town.' },
    { id: 'makawao', label: 'Makawao', lat: 20.8536, lon: -156.3167, note: 'Upcountry paniolo town on Haleakalā slope.' },
    { id: 'kula', label: 'Kula', lat: 20.7922, lon: -156.3269, note: 'Cool Upcountry farming slopes.' },
    { id: 'polipoli', label: 'Polipoli Spring', lat: 20.6789, lon: -156.3328, note: 'High-elevation cedar forest at 6,200 ft.' },
    { id: 'kipahulu', label: 'Kīpahulu Coast', lat: 20.6594, lon: -156.0453, note: 'Coastal valley on southeast Haleakalā.' }
  ];

  // Exact single-line geometric plotter font matching the Blender render (slashed 0, kahakō, ʻokina)
  const STROKE_FONT = {
    '0': [[[.15,.05],[.85,.05],[.85,.95],[.15,.95],[.15,.05]],[[.20,.15],[.80,.85]]],
    '1': [[[.28,.78],[.52,.95],[.52,.05]],[[.25,.05],[.78,.05]]],
    '2': [[[.15,.75],[.30,.95],[.70,.95],[.85,.78],[.85,.60],[.15,.05],[.85,.05]]],
    '3': [[[.18,.82],[.35,.95],[.72,.95],[.85,.78],[.72,.52],[.42,.52]],[[.72,.52],[.87,.32],[.72,.05],[.30,.05],[.15,.18]]],
    '4': [[[.70,.05],[.70,.95],[.15,.35],[.88,.35]]],
    '5': [[[.82,.95],[.20,.95],[.18,.55],[.68,.55],[.85,.38],[.85,.18],[.68,.05],[.25,.05],[.15,.15]]],
    '6': [[[.78,.85],[.62,.95],[.30,.95],[.15,.72],[.15,.20],[.32,.05],[.70,.05],[.85,.22],[.85,.42],[.68,.55],[.15,.55]]],
    '7': [[[.15,.95],[.85,.95],[.38,.05]]],
    '8': [[[.32,.52],[.18,.68],[.18,.82],[.34,.95],[.66,.95],[.82,.82],[.82,.68],[.68,.52],[.32,.52],[.15,.34],[.15,.18],[.32,.05],[.68,.05],[.85,.18],[.85,.34],[.68,.52]]],
    '9': [[[.85,.45],[.32,.45],[.15,.60],[.15,.80],[.32,.95],[.70,.95],[.85,.80],[.85,.22],[.68,.05],[.28,.05]]],
    'A': [[[.10,.05],[.50,.95],[.90,.05]],[[.25,.38],[.75,.38]]],
    'Ā': [[[.10,.05],[.50,.88],[.90,.05]],[[.25,.36],[.75,.36]],[[.22,1.06],[.78,1.06]]],
    'B': [[[.15,.05],[.15,.95],[.68,.95],[.82,.80],[.82,.64],[.68,.52],[.15,.52]],[[.68,.52],[.86,.38],[.86,.18],[.68,.05],[.15,.05]]],
    'C': [[[.84,.80],[.68,.95],[.34,.95],[.16,.75],[.16,.25],[.34,.05],[.68,.05],[.84,.20]]],
    'D': [[[.15,.05],[.15,.95],[.60,.95],[.84,.72],[.84,.28],[.60,.05],[.15,.05]]],
    'E': [[[.82,.95],[.18,.95],[.18,.05],[.82,.05]],[[.18,.52],[.68,.52]]],
    'Ē': [[[.82,.86],[.18,.86],[.18,.05],[.82,.05]],[[.18,.48],[.68,.48]],[[.22,1.06],[.78,1.06]]],
    'F': [[[.82,.95],[.18,.95],[.18,.05]],[[.18,.52],[.68,.52]]],
    'G': [[[.84,.80],[.68,.95],[.34,.95],[.16,.75],[.16,.25],[.34,.05],[.72,.05],[.84,.20],[.84,.48],[.52,.48]]],
    'H': [[[.16,.05],[.16,.95]],[[.84,.05],[.84,.95]],[[.16,.52],[.84,.52]]],
    'I': [[[.28,.95],[.72,.95]],[[.50,.95],[.50,.05]],[[.28,.05],[.72,.05]]],
    'Ī': [[[.28,.86],[.72,.86]],[[.50,.86],[.50,.05]],[[.28,.05],[.72,.05]],[[.22,1.06],[.78,1.06]]],
    'J': [[[.75,.95],[.75,.25],[.58,.05],[.28,.05],[.15,.22]]],
    'K': [[[.18,.05],[.18,.95]],[[.84,.95],[.18,.44]],[[.38,.58],[.86,.05]]],
    'L': [[[.20,.95],[.20,.05],[.84,.05]]],
    'M': [[[.12,.05],[.12,.95],[.50,.42],[.88,.95],[.88,.05]]],
    'N': [[[.16,.05],[.16,.95],[.84,.05],[.84,.95]]],
    'O': [[[.32,.95],[.68,.95],[.85,.76],[.85,.24],[.68,.05],[.32,.05],[.15,.24],[.15,.76],[.32,.95]]],
    'Ō': [[[.32,.88],[.68,.88],[.85,.70],[.85,.24],[.68,.05],[.32,.05],[.15,.24],[.15,.70],[.32,.88]],[[.22,1.06],[.78,1.06]]],
    'P': [[[.18,.05],[.18,.95],[.68,.95],[.84,.80],[.84,.62],[.68,.48],[.18,.48]]],
    'Q': [[[.32,.95],[.68,.95],[.85,.76],[.85,.24],[.68,.05],[.32,.05],[.15,.24],[.15,.76],[.32,.95]],[[.58,.28],[.90,.02]]],
    'R': [[[.18,.05],[.18,.95],[.68,.95],[.84,.80],[.84,.62],[.68,.48],[.18,.48]],[[.55,.48],[.86,.05]]],
    'S': [[[.82,.82],[.68,.95],[.32,.95],[.16,.80],[.16,.64],[.32,.52],[.68,.46],[.84,.34],[.84,.18],[.68,.05],[.30,.05],[.14,.18]]],
    'T': [[[.12,.95],[.88,.95]],[[.50,.95],[.50,.05]]],
    'U': [[[.16,.95],[.16,.24],[.34,.05],[.66,.05],[.84,.24],[.84,.95]]],
    'Ū': [[[.16,.86],[.16,.24],[.34,.05],[.66,.05],[.84,.24],[.84,.86]],[[.22,1.06],[.78,1.06]]],
    'V': [[[.14,.95],[.50,.05],[.86,.95]]],
    'W': [[[.10,.95],[.28,.05],[.50,.55],[.72,.05],[.90,.95]]],
    'X': [[[.15,.95],[.85,.05]],[[.85,.95],[.15,.05]]],
    'Y': [[[.14,.95],[.50,.48],[.86,.95]],[[.50,.48],[.50,.05]]],
    'Z': [[[.15,.95],[.85,.95],[.15,.05],[.85,.05]]],
    '.': [[[.42,.06],[.54,.06],[.54,.14],[.42,.14],[.42,.06]]],
    ',': [[[.52,.16],[.40,-.04]]],
    '/': [[[.22,.05],[.78,.95]]],
    '·': [[[.44,.46],[.56,.46],[.56,.56],[.44,.56],[.44,.46]]],
    'ʻ': [[[.54,.96],[.38,.82],[.52,.72]]],
    "'": [[[.54,.96],[.38,.82],[.52,.72]]],
    '‘': [[[.54,.96],[.38,.82],[.52,.72]]],
    '’': [[[.46,.96],[.62,.82],[.48,.72]]],
    '-': [[[.18,.50],[.82,.50]]],
    '(': [[[.66,.95],[.38,.74],[.32,.50],[.38,.26],[.66,.05]]],
    ')': [[[.34,.95],[.62,.74],[.68,.50],[.62,.26],[.34,.05]]],
    '°': [[[.32,.92],[.58,.92],[.58,.68],[.32,.68],[.32,.92]]],
    '&': [[[.84,.08],[.24,.64],[.24,.82],[.40,.95],[.60,.95],[.72,.82],[.62,.64],[.18,.34],[.18,.16],[.34,.05],[.58,.05],[.84,.36]]],
    ':': [[[.44,.70],[.56,.70],[.56,.60],[.44,.60],[.44,.70]],[[.44,.22],[.56,.22],[.56,.12],[.44,.12],[.44,.22]]],
    '!': [[[.50,.95],[.50,.28]],[[.44,.14],[.56,.14],[.56,.05],[.44,.05],[.44,.14]]],
    ' ': []
  };

  function geoToSvg(lat, lon) {
    return {
      x: 1983.0 + (lon + 156.0) * 2478.75,
      y: 808.0 - (lat - 20.80) * 2615.0
    };
  }

  function svgToGeo(x, y) {
    return {
      lon: -156.0 + (x - 1983.0) / 2478.75,
      lat: 20.80 - (y - 808.0) / 2615.0
    };
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Exact unified physics model from Engineering Spec v3.1 (Bantam Tools NextDraw 1117)
  function computePlotPhysics(entries, ohanaName, dateText) {
    const n = entries.length;
    if (n === 0) return { chars: 0, inkM: 0, lifts: 0, seconds: 0 };
    const headerChars = Math.max(12, (ohanaName || '').length + (dateText || '').length + 10);
    let totalChars = headerChars;
    entries.forEach((e, idx) => {
      const noteLen = idx < 3 ? e.note.length : 0; // Top 3 carry full custom notes; 04 to 10 compact coords
      totalChars += (e.label.length + noteLen + 20);
    });
    const inkMm = totalChars * 9.5 + n * 22;
    const lifts = Math.round(totalChars * 1.55 + n * 4);
    const lineReturns = Math.min(n, 3) * 3 + Math.max(0, n - 3) * 1;
    const travelMm = 4.0 * lifts + 120.0 * lineReturns + 180.0 * n;
    const seconds = (inkMm / 55) + (travelMm / 150) + (lifts * 0.140) + 6.0;
    return { chars: totalChars, inkM: inkMm / 1000, lifts, seconds };
  }

  function formatMinSec(sec) {
    if (sec <= 0) return '0:00';
    const totalSec = Math.round(sec);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  // Draggable HTML Text-Box Layout State (in normalized 0..100% of composer stage)
  const DEFAULT_BOXES = {
    ohana: { x: 60, y: 8, w: 36, h: 19 },
    top3:  { x: 4,  y: 8, w: 53, h: 84 },
    rest:  { x: 60, y: 31, w: 36, h: 62 }
  };

  let boxes = JSON.parse(JSON.stringify(DEFAULT_BOXES));
  let selectedStampStyle = 'ring';
  let cvOverlayEnabled = true;
  let spots = [];
  let plotAnimId = null;

  const viewport = document.getElementById('sim-viewport');
  const mapSvg = document.getElementById('sim-map-svg');
  const spotList = document.getElementById('sim-spot-list');
  const hudGps = document.getElementById('sim-hud-gps');
  const hudDetect = document.getElementById('sim-hud-detect');
  const statTime = document.getElementById('sim-stat-time');
  const statChars = document.getElementById('sim-stat-chars');
  const statInk = document.getElementById('sim-stat-ink');
  const ohanaInput = document.getElementById('sim-ohana-input');
  const dateInput = document.getElementById('sim-date-input');
  const composerStage = document.getElementById('sim-composer-stage');
  const composerSvg = document.getElementById('sim-composer-svg');
  const plotterStatus = document.getElementById('sim-plotter-status');

  if (!viewport || !mapSvg || !composerStage || !composerSvg) return;

  function loadDefaultTrip() {
    if (ohanaInput) ohanaInput.value = 'Lee ʻOhana';
    if (dateInput) dateInput.value = 'Maui · Dec 2026';
    const defaults = [
      'haleakala', 'honolua', 'hookipa',
      'kaanapali', 'iao', 'wailea', 'oneloa', 'molokini', 'waianapanapa', 'hana'
    ];
    spots = defaults.map((id, i) => {
      const p = MAUI_PLACES.find(x => x.id === id);
      const pt = geoToSvg(p.lat, p.lon);
      return {
        uid: Date.now() + i,
        label: p.label,
        lat: p.lat,
        lon: p.lon,
        x: pt.x,
        y: pt.y,
        note: p.note,
        style: i < 3 ? 'ring' : (i % 2 === 0 ? 'ring' : 'star'),
        rot: ((i * 19) % 24) - 12
      };
    });
    renderAll(false);
  }

  function renderMapOverlay() {
    let html = `
      <defs>
        <filter id="inkRough" x="-25%" y="-25%" width="150%" height="150%">
          <feTurbulence type="fractalNoise" baseFrequency="0.065" numOctaves="2" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="4.5" />
        </filter>
      </defs>
      <image href="/map-workshop/assets/maui-lidar-v3_1.jpg" x="0" y="0" width="2400" height="1600" />
    `;

    if (cvOverlayEnabled) {
      const tags = [
        { x: VB.x + 28, y: VB.y + 28, id: 'TAG 0' },
        { x: VB.x + VB.w - 104, y: VB.y + 28, id: 'TAG 1' },
        { x: VB.x + VB.w - 104, y: VB.y + VB.h - 116, id: 'TAG 2' },
        { x: VB.x + 28, y: VB.y + VB.h - 116, id: 'TAG 3' }
      ];
      html += `<rect x="${VB.x + 66}" y="${VB.y + 66}" width="${VB.w - 132}" height="${VB.h - 144}" fill="none" stroke="#256847" stroke-width="3" stroke-dasharray="16 12" opacity="0.65" />`;
      for (const t of tags) {
        html += `
          <g transform="translate(${t.x},${t.y})">
            <rect width="76" height="76" fill="#142b23" stroke="#6ee09e" stroke-width="3" />
            <rect x="13" y="13" width="18" height="18" fill="#edf2ec" />
            <rect x="45" y="13" width="18" height="18" fill="#edf2ec" />
            <rect x="13" y="45" width="18" height="18" fill="#edf2ec" />
            <rect x="34" y="34" width="26" height="26" fill="#6ee09e" opacity="0.82" />
            <text x="38" y="100" text-anchor="middle" fill="#faf7ef" font-family="SF Mono, monospace" font-size="22" font-weight="700">${t.id}</text>
          </g>
        `;
      }
    }

    spots.forEach((s, idx) => {
      const num = idx + 1;
      const isTop3 = idx < 3;
      const r = isTop3 ? 42 : 34;
      html += `<g transform="translate(${s.x.toFixed(1)},${s.y.toFixed(1)})">`;
      html += `<g transform="rotate(${s.rot})" filter="url(#inkRough)" opacity="0.93">`;
      if (s.style === 'ring') {
        html += `<circle r="${r}" fill="rgba(185,66,40,0.14)" stroke="#b94228" stroke-width="${isTop3 ? 8.5 : 7}" />`;
        html += `<circle r="9" fill="#b94228" />`;
      } else if (s.style === 'star') {
        html += `<circle r="${r}" fill="none" stroke="#b94228" stroke-width="6" stroke-dasharray="12 6" />`;
        html += `<polygon points="0,-20 6,-6 20,-6 8,4 12,18 0,10 -12,18 -8,4 -20,-6 -6,-6" fill="#b94228" />`;
      } else {
        html += `<rect x="-32" y="-32" width="64" height="64" rx="8" fill="rgba(185,66,40,0.13)" stroke="#b94228" stroke-width="7" />`;
        html += `<path d="M-16,8 L0,-18 L16,8 Z" fill="#b94228" />`;
      }
      html += `</g>`;

      if (cvOverlayEnabled) {
        html += `
          <rect x="-52" y="-52" width="104" height="104" fill="none" stroke="#1e3127" stroke-width="2.5" stroke-dasharray="8 6" opacity="0.82" />
          <rect x="34" y="-58" width="48" height="38" fill="${isTop3 ? '#b94228' : '#1e3127'}" />
          <text x="58" y="-31" text-anchor="middle" fill="#faf7ef" font-family="SF Mono, monospace" font-size="23" font-weight="700">${String(num).padStart(2, '0')}</text>
        `;
      }
      html += `</g>`;
    });

    mapSvg.innerHTML = html;
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, '&quot;');
  }

  function renderSpotList() {
    if (spots.length === 0) {
      spotList.innerHTML = `<div class="mw-spot-item"><span class="mw-spot-gps">Click anywhere on Maui to stamp your first location (up to 10 spots).</span></div>`;
      return;
    }
    spotList.innerHTML = spots.map((s, idx) => `
      <div class="mw-spot-item" data-uid="${s.uid}">
        <div class="mw-spot-row">
          <span class="mw-spot-name">${String(idx + 1).padStart(2, '0')} &middot; ${escapeHtml(s.label)} ${idx < 3 ? '<span class="mw-badge is-stamp" style="margin-left:4px;">Top 3 Big</span>' : ''}</span>
          <span class="mw-spot-gps">${s.lat.toFixed(4)}&deg;N, ${Math.abs(s.lon).toFixed(4)}&deg;W</span>
          <span style="display:inline-flex;align-items:center;gap:4px;">
            ${idx >= 3 ? `<button type="button" class="mw-spot-promote" data-promote="${s.uid}" title="Promote into Featured Top 3">&#8593; Top 3</button>` : ''}
            <button type="button" class="mw-spot-remove" data-remove="${s.uid}" aria-label="Remove spot">&times;</button>
          </span>
        </div>
        ${idx < 3
          ? `<input type="text" class="mw-spot-input" name="spot-note-${idx + 1}" data-note="${s.uid}" maxlength="48" value="${escapeAttr(s.note)}" aria-label="Custom handwriting note for ${escapeAttr(s.label)}" />`
          : `<div class="mw-spot-compact-note">Right-column compact entry (name + GPS)</div>`
        }
      </div>
    `).join('');

    spotList.querySelectorAll('[data-promote]').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = Number(btn.getAttribute('data-promote'));
        const i = spots.findIndex(s => s.uid === uid);
        if (i >= 3) {
          const [picked] = spots.splice(i, 1);
          spots.splice(2, 0, picked);
          renderAll(false);
        }
      });
    });

    spotList.querySelectorAll('[data-remove]').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = Number(btn.getAttribute('data-remove'));
        spots = spots.filter(s => s.uid !== uid);
        renderAll(false);
      });
    });

    spotList.querySelectorAll('[data-note]').forEach(inp => {
      inp.addEventListener('input', () => {
        const uid = Number(inp.getAttribute('data-note'));
        const item = spots.find(s => s.uid === uid);
        if (item) {
          item.note = inp.value;
          updateStatsAndComposer(false);
        }
      });
    });
  }

  const NARROW_GLYPHS = new Set([' ', '.', ',', '·', 'ʻ', "'", '‘', '’', ':', '!', '(', ')', '°']);

  function measureStrokeText(text, chH) {
    const step = chH * 0.86;
    let w = 0;
    for (const ch of String(text).toUpperCase()) {
      const mult = NARROW_GLYPHS.has(ch) ? 0.56 : (ch === '/' || ch === '-' ? 0.85 : 1.0);
      w += step * mult;
    }
    return w;
  }

  // Convert text string into single-line SVG stroke path segments in composer space (600 x 450)
  function buildTextStrokes(text, x0, yBaseline, chH, strokeWidth, color, outArr, maxW = null) {
    let effH = chH;
    if (maxW && maxW > 0) {
      const naturalW = measureStrokeText(text, chH);
      if (naturalW > maxW) effH = chH * (maxW / naturalW);
    }
    const chW = effH * 0.66;
    const step = effH * 0.86;
    let cx = x0;
    for (const ch of String(text).toUpperCase()) {
      const glyph = STROKE_FONT[ch];
      if (glyph) {
        for (const poly of glyph) {
          if (poly.length < 2) continue;
          const pts = poly.map(([px, py]) => [cx + px * chW, yBaseline - py * effH]);
          outArr.push({ pts, w: strokeWidth, color });
        }
      }
      const mult = NARROW_GLYPHS.has(ch) ? 0.56 : (ch === '/' || ch === '-' ? 0.85 : 1.0);
      cx += step * mult;
    }
  }

  function renderComposerSvg(progress, snapGuides = []) {
    const W = 600, H = 450;
    const strokes = [];
    const inkDark = '#1c241f';
    const inkMid = '#46544b';
    const inkRust = '#b43e25';

    const ohanaTxt = (ohanaInput?.value || 'LEE ʻOHANA').trim() || 'LEE ʻOHANA';
    const dateTxt = (dateInput?.value || 'MAUI · DEC 2026').trim() || 'MAUI · DEC 2026';

    // 1. ʻOhana + Date Block (fitted strictly inside box width, clear of inside top drag tag)
    const ob = boxes.ohana;
    const ox = (ob.x / 100) * W + 6;
    const oy = (ob.y / 100) * H + 40;
    const oMaxW = (ob.w / 100) * W - 14;
    buildTextStrokes(ohanaTxt.slice(0, 20), ox, oy, 18.5, 1.75, inkDark, strokes, oMaxW);
    buildTextStrokes(dateTxt.slice(0, 24), ox + 1, oy + 17, 8.2, 0.98, inkRust, strokes, oMaxW);

    // 2. Top 3 Big & Bold Block (fitted strictly inside box width)
    const tb = boxes.top3;
    const tx = (tb.x / 100) * W + 6;
    const ty = (tb.y / 100) * H + 28;
    const tMaxW = (tb.w / 100) * W - 14;
    buildTextStrokes('TOP THREE PLACES', tx, ty, 7.0, 0.88, inkRust, strokes, tMaxW);
    spots.slice(0, 3).forEach((s, i) => {
      const rowY = ty + 34 + i * 108;
      buildTextStrokes(String(i + 1).padStart(2, '0'), tx, rowY, 20, 1.85, inkRust, strokes);
      buildTextStrokes(s.label.slice(0, 22), tx + 38, rowY, 19, 1.75, inkDark, strokes, tMaxW - 40);
      buildTextStrokes(`${s.lat.toFixed(4)} N / ${Math.abs(s.lon).toFixed(4)} W`, tx + 39, rowY + 16, 7.6, 0.88, inkMid, strokes, tMaxW - 42);
      buildTextStrokes(s.note.slice(0, 48), tx + 39, rowY + 30, 8.2, 0.96, inkDark, strokes, tMaxW - 42);
    });

    // 3. Secondary 04 to 10 Smaller Detail Block (fitted strictly inside box width)
    const rb = boxes.rest;
    const rx = (rb.x / 100) * W + 6;
    const ry = (rb.y / 100) * H + 26;
    const rMaxW = (rb.w / 100) * W - 14;
    if (spots.length > 3) {
      buildTextStrokes('MORE STOPS · 04 TO 10', rx, ry, 6.6, 0.82, inkMid, strokes, rMaxW);
      spots.slice(3, 10).forEach((s, i) => {
        const rowY = ry + 23 + i * 33;
        buildTextStrokes(String(i + 4).padStart(2, '0'), rx, rowY, 10.0, 1.1, inkRust, strokes);
        buildTextStrokes(s.label.slice(0, 20), rx + 22, rowY, 10.0, 1.05, inkDark, strokes, rMaxW - 24);
        buildTextStrokes(`${s.lat.toFixed(4)} N / ${Math.abs(s.lon).toFixed(4)} W`, rx + 23, rowY + 11, 6.0, 0.76, inkMid, strokes, rMaxW - 25);
      });
    }

    const limit = Math.floor(strokes.length * progress);
    let svgInner = `
      <rect x="0" y="0" width="${W}" height="${H}" fill="#efe5ca" />
      <line x1="16" y1="14" x2="${W - 16}" y2="14" stroke="#9b6636" stroke-width="1" opacity="0.4" />
    `;

    // Snap alignment guides while dragging
    for (const g of snapGuides) {
      if (g.axis === 'x') {
        const gx = (g.val / 100) * W;
        svgInner += `<line x1="${gx}" y1="0" x2="${gx}" y2="${H}" stroke="#b94228" stroke-width="1" stroke-dasharray="4 3" opacity="0.8" />`;
      } else {
        const gy = (g.val / 100) * H;
        svgInner += `<line x1="0" y1="${gy}" x2="${W}" y2="${gy}" stroke="#b94228" stroke-width="1" stroke-dasharray="4 3" opacity="0.8" />`;
      }
    }

    // Subtle divider rule under ʻOhana block
    svgInner += `<line x1="${ox}" y1="${oy + 30}" x2="${ox + (ob.w / 100) * W - 14}" y2="${oy + 30}" stroke="#1c241f" stroke-width="0.9" opacity="0.28" />`;

    let lastPen = null;
    for (let i = 0; i < limit; i++) {
      const st = strokes[i];
      const d = 'M' + st.pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L');
      svgInner += `<path d="${d}" fill="none" stroke="${st.color}" stroke-width="${st.w}" stroke-linecap="round" stroke-linejoin="round" />`;
      lastPen = st.pts[st.pts.length - 1];
    }

    if (progress > 0 && progress < 1 && lastPen) {
      svgInner += `
        <circle cx="${lastPen[0].toFixed(1)}" cy="${lastPen[1].toFixed(1)}" r="5" fill="none" stroke="#b94228" stroke-width="1.5" />
        <line x1="${lastPen[0].toFixed(1)}" y1="${lastPen[1].toFixed(1)}" x2="${(lastPen[0] + 18).toFixed(1)}" y2="${(lastPen[1] - 20).toFixed(1)}" stroke="#1c241f" stroke-width="2.2" />
      `;
    }

    composerSvg.innerHTML = svgInner;
  }

  function syncDragBoxPositions() {
    for (const key of ['ohana', 'top3', 'rest']) {
      const el = composerStage.querySelector(`[data-drag-box="${key}"]`);
      if (!el) continue;
      const b = boxes[key];
      el.style.left = `${b.x}%`;
      el.style.top = `${b.y}%`;
      el.style.width = `${b.w}%`;
      el.style.height = `${b.h}%`;
    }
  }

  // Pointer-capture drag-and-snap handler for easy, accurate HTML text-box placement
  function initDraggableBoxes() {
    composerStage.querySelectorAll('[data-drag-box]').forEach(el => {
      const key = el.getAttribute('data-drag-box');
      let startX = 0, startY = 0, origX = 0, origY = 0;

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        el.classList.add('is-dragging');
        startX = e.clientX;
        startY = e.clientY;
        origX = boxes[key].x;
        origY = boxes[key].y;
      });

      el.addEventListener('pointermove', (e) => {
        if (!el.classList.contains('is-dragging')) return;
        const rect = composerStage.getBoundingClientRect();
        let nx = origX + ((e.clientX - startX) / rect.width) * 100;
        let ny = origY + ((e.clientY - startY) / rect.height) * 100;
        nx = Math.max(2, Math.min(98 - boxes[key].w, nx));
        ny = Math.max(4, Math.min(96 - boxes[key].h, ny));

        // Magnetic snap to grid margins (4%, 60%) and sibling edges
        const guides = [];
        const xSnaps = [4, 50, 60];
        const ySnaps = [8, 31];
        for (const k2 of Object.keys(boxes)) {
          if (k2 === key) continue;
          xSnaps.push(boxes[k2].x);
          ySnaps.push(boxes[k2].y);
        }
        for (const sx of xSnaps) {
          if (Math.abs(nx - sx) < 1.8) { nx = sx; guides.push({ axis: 'x', val: sx }); break; }
        }
        for (const sy of ySnaps) {
          if (Math.abs(ny - sy) < 1.8) { ny = sy; guides.push({ axis: 'y', val: sy }); break; }
        }

        boxes[key].x = Math.round(nx * 10) / 10;
        boxes[key].y = Math.round(ny * 10) / 10;
        syncDragBoxPositions();
        renderComposerSvg(1.0, guides);
        // Portrait 11 x 17 in lower legend coordinates (279.4 mm wide, lower half y = 215..425 mm)
        const xMm = Math.round((boxes[key].x / 100) * 279.4);
        const yMm = Math.round(215 + (boxes[key].y / 100) * 210);
        plotterStatus.textContent = `BOX ${key.toUpperCase()} -> X ${xMm} MM · Y ${yMm} MM`;
      });

      const finish = (e) => {
        if (!el.classList.contains('is-dragging')) return;
        el.classList.remove('is-dragging');
        if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
        renderComposerSvg(1.0, []);
        updateStatsAndComposer(false);
      };
      el.addEventListener('pointerup', finish);
      el.addEventListener('pointercancel', finish);
    });
  }

  function updateStatsAndComposer(animate) {
    const p = computePlotPhysics(spots, ohanaInput?.value, dateInput?.value);
    statTime.textContent = formatMinSec(p.seconds);
    statChars.textContent = String(p.chars);
    statInk.textContent = `${p.inkM.toFixed(2)} m`;

    if (plotAnimId) {
      cancelAnimationFrame(plotAnimId);
      plotAnimId = null;
    }

    syncDragBoxPositions();

    if (!animate) {
      renderComposerSvg(1.0);
      plotterStatus.textContent = spots.length > 0
        ? `READY · DRAG ANY TEXT BOX TO ARRANGE · EST. ${formatMinSec(p.seconds)}`
        : 'STANDBY · STAMP MAP TO BEGIN';
      return;
    }

    const start = performance.now();
    const animDur = 4200;
    plotterStatus.textContent = 'PLOTTING SINGLE-LINE STROKES...';
    function step(now) {
      const t = Math.min(1, (now - start) / animDur);
      renderComposerSvg(t);
      if (t < 1) {
        plotAnimId = requestAnimationFrame(step);
      } else {
        plotAnimId = null;
        plotterStatus.textContent = `COMPLETE · ${p.lifts} PEN LIFTS · ${formatMinSec(p.seconds)} ACTUAL`;
      }
    }
    plotAnimId = requestAnimationFrame(step);
  }

  function renderAll(animate) {
    renderMapOverlay();
    renderSpotList();
    updateStatsAndComposer(animate);
  }

  function clientToSvg(e) {
    const rect = viewport.getBoundingClientRect();
    return {
      x: VB.x + ((e.clientX - rect.left) / rect.width) * VB.w,
      y: VB.y + ((e.clientY - rect.top) / rect.height) * VB.h
    };
  }

  viewport.addEventListener('click', (e) => {
    if (spots.length >= 10) {
      hudDetect.textContent = 'MAX 10 SPOTS REACHED · REMOVE ONE TO ADD MORE';
      return;
    }
    const pt = clientToSvg(e);
    const geo = svgToGeo(pt.x, pt.y);

    let best = MAUI_PLACES[0];
    let bestDist = Infinity;
    for (const p of MAUI_PLACES) {
      const d = haversineKm(geo.lat, geo.lon, p.lat, p.lon);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }

    const matched = bestDist <= 12.0;
    const label = matched ? best.label : `Maui Coast (${geo.lat.toFixed(2)}°N)`;
    const note = matched ? best.note : 'Custom stamped spot on Maui.';

    spots.push({
      uid: Date.now() + Math.random(),
      label,
      lat: matched ? best.lat : geo.lat,
      lon: matched ? best.lon : geo.lon,
      x: pt.x,
      y: pt.y,
      note,
      style: selectedStampStyle,
      rot: Math.round((Math.random() - 0.5) * 26)
    });

    hudDetect.textContent = matched
      ? `STAMP DETECTED -> ${label.toUpperCase()} (${bestDist.toFixed(1)} KM MATCH)`
      : `STAMP DETECTED -> CUSTOM COORDINATE (${geo.lat.toFixed(4)}°N)`;
    renderAll(false);
  });

  viewport.addEventListener('mousemove', (e) => {
    const pt = clientToSvg(e);
    const geo = svgToGeo(pt.x, pt.y);
    hudGps.textContent = `${geo.lat.toFixed(4)}° N / ${Math.abs(geo.lon).toFixed(4)}° W`;
  });

  if (ohanaInput) ohanaInput.addEventListener('input', () => updateStatsAndComposer(false));
  if (dateInput) dateInput.addEventListener('input', () => updateStatsAndComposer(false));

  document.querySelectorAll('[data-stamp-style]').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedStampStyle = btn.getAttribute('data-stamp-style');
      document.querySelectorAll('[data-stamp-style]').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
    });
  });

  const btnCv = document.getElementById('sim-toggle-cv');
  if (btnCv) {
    btnCv.addEventListener('click', () => {
      cvOverlayEnabled = !cvOverlayEnabled;
      btnCv.classList.toggle('is-active', cvOverlayEnabled);
      btnCv.textContent = cvOverlayEnabled ? 'Camera Guides: On' : 'Camera Guides: Off';
      renderMapOverlay();
    });
  }

  const btnPlot = document.getElementById('sim-run-plot');
  if (btnPlot) btnPlot.addEventListener('click', () => updateStatsAndComposer(true));

  const btnSample = document.getElementById('sim-load-sample');
  if (btnSample) btnSample.addEventListener('click', loadDefaultTrip);

  const btnResetLayout = document.getElementById('sim-reset-layout');
  if (btnResetLayout) {
    btnResetLayout.addEventListener('click', () => {
      boxes = JSON.parse(JSON.stringify(DEFAULT_BOXES));
      updateStatsAndComposer(false);
    });
  }

  const btnClear = document.getElementById('sim-clear');
  if (btnClear) {
    btnClear.addEventListener('click', () => {
      spots = [];
      hudDetect.textContent = 'BASELINE CAPTURED · READY FOR STAMP';
      renderAll(false);
    });
  }

  // Hero video controls
  const heroVid = document.getElementById('hero-demo-video');
  const btnPlayToggle = document.getElementById('vid-toggle');
  const btnReplay = document.getElementById('vid-replay');
  if (heroVid && btnPlayToggle) {
    btnPlayToggle.addEventListener('click', () => {
      if (heroVid.paused) {
        heroVid.play();
        btnPlayToggle.textContent = 'Pause';
      } else {
        heroVid.pause();
        btnPlayToggle.textContent = 'Play';
      }
    });
  }
  if (heroVid && btnReplay) {
    btnReplay.addEventListener('click', () => {
      heroVid.currentTime = 0;
      heroVid.play();
      if (btnPlayToggle) btnPlayToggle.textContent = 'Pause';
    });
  }

  // Accessible Lightbox
  const lightbox = document.getElementById('mw-lightbox');
  const lbImg = document.getElementById('mw-lb-img');
  const lbCap = document.getElementById('mw-lb-cap');
  const lbClose = document.getElementById('mw-lb-close');
  if (lightbox && lbImg && lbCap) {
    const openLb = (card) => {
      lbImg.src = card.getAttribute('data-lightbox');
      lbImg.alt = card.getAttribute('data-caption') || '';
      lbCap.textContent = card.getAttribute('data-caption') || '';
      lightbox.classList.add('is-open');
    };
    const closeLb = () => {
      lightbox.classList.remove('is-open');
      lbImg.removeAttribute('src');
    };
    document.querySelectorAll('[data-lightbox]').forEach(card => {
      card.addEventListener('click', () => openLb(card));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openLb(card);
        }
      });
    });
    if (lbClose) lbClose.addEventListener('click', closeLb);
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLb();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeLb();
    });
  }

  initDraggableBoxes();
  loadDefaultTrip();
})();
