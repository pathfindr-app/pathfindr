'use strict';
const query = new URLSearchParams(location.hash.slice(1));
let credentials = { id: query.get('id'), key: query.get('key') };
try {
  if (credentials.id && credentials.key) sessionStorage.setItem('pathfindr-private-review', JSON.stringify(credentials));
  else credentials = JSON.parse(sessionStorage.getItem('pathfindr-private-review') || 'null') || credentials;
} catch {}
history.replaceState(null, '', location.pathname);
const $ = (id) => document.getElementById(id);
let busy = false;

async function api(action) {
  const r = await fetch('/api/print-review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...credentials, action, confirmed: $('checked').checked }),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || 'Could not load order.');
  return data;
}

function formatPersonalizationLines(o) {
  const p = o.personalization;
  if (!p) return [];
  const lines = [];
  if (p.birthDate || p.birthTime || p.birthLocation) {
    lines.push(`Birth Sky: ${[p.birthDate, p.birthTime, p.birthLocation].filter(Boolean).join(' · ')}`);
  }
  const bigThree = [
    p.sunSign ? `Sun ${p.sunSign}` : '',
    p.moonSign ? `Moon ${p.moonSign}` : '',
    p.risingSign ? `Rising ${p.risingSign}` : '',
  ].filter(Boolean);
  if (bigThree.length) lines.push(`Placements: ${bigThree.join(' · ')}`);
  const styleMeta = [
    p.preset ? `Theme ${p.preset}` : '',
    p.skyVeil ? `Style ${p.skyVeil}` : '',
    p.pattern ? `Pattern ${p.pattern}` : '',
  ].filter(Boolean);
  if (styleMeta.length) lines.push(styleMeta.join(' · '));
  if (Array.isArray(p.focusedConstellations) && p.focusedConstellations.length) {
    lines.push(`Focused Constellations: ${p.focusedConstellations.join(', ')}`);
  }
  if (p.blankName || p.shirtColorName || p.frontLockup) {
    lines.push(`Garment: ${[p.blankName, p.shirtColorName, p.frontLockup ? `Front "${p.frontLockup}"` : ''].filter(Boolean).join(' · ')}`);
  }
  if (p.tarotEdition) {
    lines.push(`Tarot Edition: ${p.tarotEdition}${p.tarotSize ? ` (${p.tarotSize})` : ''}`);
  }
  return lines;
}

async function load() {
  try {
    const o = await api('load');
    const rail = o.supplierRail || 'Prodigi';
    const isSubmitted = Boolean(o.submitted || o.status === 'submitted');
    $('layout').hidden = false;
    $('title').textContent = o.title;
    const finishText =
      o.finish === 'canvas'
        ? 'Wrapped canvas · 38 mm · Solid palette-colored edges'
        : `${o.finish} · ${o.paper}`;
    const detailBlocks = [
      `Order ${o.id}${o.sku ? ` · SKU ${o.sku}` : ''}`,
      `Supplier Rail: ${rail}${o.supplierOrderId ? ` (${o.supplierOrderId})` : ''}`,
      `${o.size} · ${finishText}${o.finish === 'framed' ? ' · ' + o.frame + ' frame' : ''}`,
      ...formatPersonalizationLines(o),
      `Paid: ${new Intl.NumberFormat('en-US', { style: 'currency', currency: o.currency }).format(o.total / 100)}`,
      o.customer.name,
      o.customer.email,
      Object.values(o.customer.address).join(', '),
    ];
    $('details').textContent = detailBlocks.join('\n\n');
    const url = new URL(o.artwork);
    if (url.protocol !== 'https:') throw Error('Artwork unavailable.');
    $('art').src = url.href;
    $('original').href = url.href;
    let extraWrap = $('extra-artworks');
    if (extraWrap) extraWrap.remove();
    if (Array.isArray(o.extraArtworks) && o.extraArtworks.length) {
      extraWrap = document.createElement('div');
      extraWrap.id = 'extra-artworks';
      extraWrap.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-top:20px';
      const roleLabels = {
        front_magic_square: 'Front Left-Chest · 4×4 Arcane Magic Square',
        tarot_back: 'Tarot Card Back · 4×4 Arcane Magic Square',
        card_2: 'Card II · Moon Plate',
        card_3: 'Card III · Rising Plate',
      };
      for (const item of o.extraArtworks) {
        try {
          const itemUrl = new URL(item.url);
          if (itemUrl.protocol !== 'https:') continue;
          const label = roleLabels[item.role] || String(item.role || 'extra').replace(/_/g, ' ');
          const fig = document.createElement('figure');
          fig.style.margin = '0';
          const link = document.createElement('a');
          link.href = itemUrl.href;
          link.target = '_blank';
          link.rel = 'noopener';
          link.textContent = `${label} ↗`;
          const img = document.createElement('img');
          img.src = itemUrl.href;
          img.alt = `Additional saved artwork (${label})`;
          img.style.cssText = 'width:100%;height:auto;display:block;border:1px solid rgba(255,255,255,0.16)';
          fig.appendChild(link);
          fig.appendChild(img);
          extraWrap.appendChild(fig);
        } catch {}
      }
      if (extraWrap.childElementCount) $('art').insertAdjacentElement('afterend', extraWrap);
    }
    $('approval').hidden = isSubmitted;
    $('status').textContent = isSubmitted
      ? `This order has been submitted to ${rail}${o.supplierOrderId ? ` (Ref ${o.supplierOrderId})` : ''}.`
      : o.studioDispatchRequired
        ? `Approved for studio MTO dispatch — NOT yet submitted to ${rail}.${o.dispatchReason ? ` ${o.dispatchReason}` : ' Add supplier API token or dispatch manually.'}`
        : `Paid and waiting for your review. Nothing has been sent to ${rail}.`;
  } catch (e) {
    $('status').textContent = e.message;
  }
}

$('checked').onchange = () => {
  $('approve').disabled = busy || !$('checked').checked;
};
$('approve').onclick = async () => {
  if (busy || !$('checked').checked) return;
  busy = true;
  $('approve').disabled = true;
  $('status').textContent = 'Sending approved artwork to production…';
  try {
    await api('approve');
    await load();
  } catch (e) {
    $('status').textContent = e.message;
  } finally {
    busy = false;
    $('approve').disabled = !$('checked').checked;
  }
};
$('refresh').onclick = load;
load();
