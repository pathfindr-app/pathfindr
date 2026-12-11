/* Local cartographic study. Catalog faces continue to use prints/render.js. */
const R = require('./render.js');

function render(data, cover, hydro) {
  if (data?.id !== 'maui' || cover?.sourceId !== 'esa-worldcover-2021-v200' || hydro?.sourceId !== 'hawaii-dar-streams') {
    throw Error('Maui, WorldCover, and DAR stream inputs are required.');
  }
  const design = R.productDesign('maui', { name: 'Maui', subtitle: data.subtitle, mapTheme: 'linen' }, false, { size: '12x16' });
  const edition = R.editionData(data, design);
  const w = 1200, h = 900, box = { x: 50, y: 118, w: 1100, h: 724 };
  const bounds = [-156.78, 20.47, -155.85, 21.08];
  const merc = p => [p[0] * Math.PI / 180, Math.log(Math.tan(Math.PI / 4 + p[1] * Math.PI / 360))];
  const sw = merc(bounds.slice(0, 2)), ne = merc(bounds.slice(2));
  const scale = Math.min(box.w / (ne[0] - sw[0]), box.h / (ne[1] - sw[1]));
  const center = [(sw[0] + ne[0]) / 2, (sw[1] + ne[1]) / 2];
  const point = p => { const q = merc(p); return [box.x + box.w / 2 + (q[0] - center[0]) * scale, box.y + box.h / 2 - (q[1] - center[1]) * scale]; };
  const n = v => Number(v.toFixed(2));
  const path = points => points.map((p, i) => { const [x, y] = point(p); return `${i ? 'L' : 'M'}${n(x)},${n(y)}`; }).join('');
  const ink = '#332f28', paper = '#eee6d4', sea = '#d9e2dc', landColor = '#e8d8b6', treeInk = '#526a55';
  const land = [edition.landPolygons[7], edition.landPolygons[9]].map(rings => rings.map(ring => path(ring) + 'Z').join(''));
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="3600" height="2700" viewBox="0 0 ${w} ${h}" role="img" aria-label="Data illustrated map of Maui"><title>Maui</title><metadata>Terrain: UH HMRG / PacIOOS, roughly 300 m samples. Shoreline and streams: Hawaiʻi Statewide GIS. Tree cover: ESA WorldCover 2021 v200. Place anchors: registered Pathfindr Maui pack and USGS Haleakalā coordinate. Decorative map, not for navigation.</metadata><defs><clipPath id="map"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"/></clipPath><clipPath id="land">${land.map(d => `<path d="${d}" fill-rule="evenodd"/>`).join('')}</clipPath><pattern id="grain" width="27" height="29" patternUnits="userSpaceOnUse"><circle cx="4" cy="7" r=".28" fill="${ink}" opacity=".11"/><circle cx="18" cy="22" r=".22" fill="${ink}" opacity=".1"/></pattern></defs><rect width="${w}" height="${h}" fill="${paper}"/><rect width="${w}" height="${h}" fill="url(#grain)"/><text x="50" y="81" fill="${ink}" font-family="Baskerville,Georgia,serif" font-size="56" letter-spacing="2">Maui</text><path d="M242 75H1150" stroke="${ink}" stroke-width=".8"/><g clip-path="url(#map)"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="${sea}"/>`;
  svg += land.map(d => `<path d="${d}" fill="${landColor}" fill-rule="evenodd" stroke="${ink}" stroke-width="1.45"/>`).join('');
  svg += '<g clip-path="url(#land)">';
  for (const contour of edition.terrain || []) {
    if (contour.height < 500 || contour.height % 500 !== 0) continue;
    svg += `<path data-elevation="${contour.height}" d="${path(contour.points)}" fill="none" stroke="#8c806b" stroke-width=".62" opacity=".24"/>`;
  }
  for (const stream of hydro.streams) {
    const perennial = stream.type === 'PERENNIAL';
    svg += `<path data-stream="${R.escape(stream.type)}" d="${path(stream.points)}" fill="none" stroke="#577d7d" stroke-width="${perennial ? 1.05 : .62}" stroke-opacity="${perennial ? .72 : .47}" ${perennial ? '' : 'stroke-dasharray="2.4 2.4"'} stroke-linecap="round"/>`;
  }
  const visibleTrees = [];
  for (const [lon, lat, fraction] of cover.cells) {
    const [x, y] = point([lon, lat]);
    if (x < box.x + 10 || x > box.x + box.w - 10 || y < box.y + 10 || y > box.y + box.h - 10) continue;
    const seed = Math.floor(Math.abs(Math.sin(lon * 12.9898 + lat * 78.233)) * 43758.5453) % 6;
    if (seed > (fraction >= .7 ? 2 : fraction >= .4 ? 1 : 0)) continue;
    const radius = 3.4 + fraction * 1.4, tx = n(x), ty = n(y), r = n(radius);
    visibleTrees.push([x, y, fraction]);
    svg += `<path data-tree-cover="${fraction}" d="M${tx} ${n(ty+5)}V${n(ty-r*1.5)}M${n(tx-r*.7)} ${n(ty-r*.4)}L${tx} ${n(ty-r*1.5)} ${n(tx+r*.7)} ${n(ty-r*.4)}M${n(tx-r)} ${n(ty+1)}L${tx} ${n(ty-r*.7)} ${n(tx+r)} ${n(ty+1)}" fill="none" stroke="${treeInk}" stroke-width=".7" stroke-linecap="round" stroke-linejoin="round" opacity=".56"/>`;
  }
  const bins = new Map();
  for (const mark of edition.hachures || []) {
    const mid = [(mark.points[0][0] + mark.points[1][0]) / 2, (mark.points[0][1] + mark.points[1][1]) / 2];
    const [x, y] = point(mid);
    if (x < box.x + 15 || x > box.x + box.w - 15 || y < box.y + 15 || y > box.y + box.h - 15) continue;
    const key = `${Math.floor(x / 22)}:${Math.floor(y / 21)}`;
    const bin = bins.get(key) || { x: 0, y: 0, weight: 0, count: 0 };
    bin.x += x; bin.y += y; bin.weight += mark.weight; bin.count++;
    bins.set(key, bin);
  }
  for (const bin of bins.values()) {
    const strength = bin.weight / bin.count;
    if (bin.count < 2 || strength < .43 || Math.abs(Math.round(bin.x + bin.y * 7)) % 3 !== 0) continue;
    const x = bin.x / bin.count, y = bin.y / bin.count;
    if (visibleTrees.some(tree => tree[2] > .45 && Math.hypot(tree[0] - x, tree[1] - y) < 15)) continue;
    const size = 6 + strength * 7;
    svg += `<path data-mountain-density="${n(strength)}" d="M${n(x-size)} ${n(y+size*.55)}L${n(x-size*.24)} ${n(y-size*.88)} ${n(x+size*.13)} ${n(y-size*.3)} ${n(x+size*.53)} ${n(y-size*.77)} ${n(x+size)} ${n(y+size*.55)}M${n(x-size*.68)} ${n(y+size*.2)}l${n(size*.43)} -${n(size*.28)} ${n(size*.3)} ${n(size*.15)}" fill="none" stroke="${ink}" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round" opacity=".62"/>`;
  }
  svg += '</g>';
  const names = ['Lāhainā', 'Kāʻanapali', 'Wailuku', 'Kahului', 'Pāʻia', 'Makawao', 'Kīhei', 'Wailea', 'Hāna'];
  const offset = { Lāhainā: [9,-9], 'Kāʻanapali':[9,-8], Wailuku:[-48,-13], Kahului:[11,22], 'Pāʻia':[8,-12], Makawao:[10,-9], 'Kīhei':[10,-8], Wailea:[9,16], 'Hāna':[-51,-9] };
  for (const name of names) {
    const label = edition.labels.find(item => item.name === name);
    if (!label) throw Error(`Missing registered Maui label: ${name}`);
    const [x, y] = point(label.pos), [dx, dy] = offset[name];
    svg += `<g data-place="${R.escape(name)}"><circle cx="${n(x)}" cy="${n(y)}" r="2.35" fill="${ink}"/><text x="${n(x+dx)}" y="${n(y+dy)}" fill="${ink}" stroke="${landColor}" stroke-width="3.2" paint-order="stroke" font-family="Baskerville,Georgia,serif" font-style="italic" font-size="18">${R.escape(name)}</text></g>`;
  }
  const [peakX, peakY] = point([-156.25,20.718]);
  svg += `<g data-place="Haleakalā"><circle cx="${n(peakX)}" cy="${n(peakY)}" r="2.6" fill="${ink}"/><path d="M${n(peakX)} ${n(peakY)}l-14 16" stroke="${ink}" stroke-width=".7"/><text x="${n(peakX-95)}" y="${n(peakY+29)}" fill="${ink}" stroke="${landColor}" stroke-width="3.2" paint-order="stroke" font-family="Baskerville,Georgia,serif" font-style="italic" font-size="22">Haleakalā</text></g></g>`;
  svg += `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="none" stroke="${ink}" stroke-width="1"/><text x="50" y="870" fill="${ink}" font-family="Baskerville,Georgia,serif" font-size="10">Terrain: UH HMRG / PacIOOS · Coast &amp; streams: Hawaiʻi Statewide GIS · Tree cover: ESA WorldCover 2021 · Places: © OpenStreetMap contributors (ODbL), openstreetmap.org/copyright</text></svg>`;
  return svg;
}

module.exports = { render };
