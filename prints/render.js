/* Shared, deterministic poster compositor. Used by the studio and fulfillment. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./assets/fonts/lettering.js'),require('./assets/ornaments/plumeria.js'),require('./edition-catalog.js'),require('./product-catalog.js'));
  else root.PrintRenderer = factory(root.PrintLettering,root.PrintPlumeria,root.PrintEditionCatalog,root.PrintProducts);
})(typeof window !== 'undefined' ? window : this, function (lettering, plumeria, editions, products) {
  'use strict';
  editions=editions||{};
  const curated=products?.editions?.curated||{name:'Mauka to Makai',headerLeft:'Topography & Bathymetry'};
  function formatPlaceName(value){
    return String(value||'').normalize('NFC').replace(/\s+/g,' ').trim().split(' ').map((word,index)=>{
      if(/^(OGG|KOA|HNL|LIH|USA)$/.test(word))return word;
      if(index>0&&/^(to|of|the|and|in|at|a|an)$/i.test(word))return word.toLowerCase();
      if(word===word.toUpperCase())word=word.toLowerCase();
      return word.replace(/(^|[-/])([ʻ‘’']?)(\p{L})/gu,(_,sep,mark,c)=>sep+mark+c.toLocaleUpperCase('en-US'));
    }).join(' ');
  }
  function placeHeadingFits(value){const name=formatPlaceName(value);return name.length<=60&&(lettering?lettering.measure(name,15.5,'regular',.35):name.length*7)<342;}
  const themes = {
    survey: {name:'Survey',paper:'#efe5cb',land:'#e1d3ac',water:'#e4e2d1',park:'#a7b395',road:'#e8ddc2',major:'#8e7959',ink:'#354237',accent:'#9c563b',building:'#c8bc99',contour:'#738778'},
    pacific: { name:'Pacific', paper:'#f5efdf', land:'#eee3cb', water:'#326c70', park:'#c5c5a1', road:'#e1d5bd', major:'#ad987a', ink:'#294749', accent:'#c26b45', building:'#d6cbb1', contour:'#c2dbd2' },
    coastal: { name: 'Coastal', paper: '#f5f1e8', land: '#ebe6d9', water: '#bbcdd0', park: '#c4cbb5', road: '#faf8f0', major: '#b9916d', ink: '#283e41', accent: '#b95638', building: '#d9d1c1' },
    ink: { name: 'India ink', paper: '#f5f2e9', land: '#e7e3d9', water: '#d0cec5', park: '#bfc3b5', road: '#faf8ef', major: '#37413d', ink: '#27312d', accent: '#796449', building: '#d3d1c5' },
    night: { name: 'After hours', paper: '#223632', land: '#2b4540', water: '#1b2c29', park: '#38534b', road: '#648075', major: '#d8c194', ink: '#f0e6cd', accent: '#e6b88d', building: '#36514a' },
    clay: { name: 'Terracotta', paper: '#f4e8d9', land: '#e7d6c3', water: '#ceada0', park: '#bfc0a0', road: '#fbf0dd', major: '#a87054', ink: '#623c2d', accent: '#a34732', building: '#d9c4ab' },
    'orange-sunshine': { name: 'Orange Sunshine', paper: '#fff3d8', land: '#f5dfa9', water: '#edaa60', park: '#c2ba80', road: '#fff7df', major: '#a97137', ink: '#57361f', accent: '#c65720', building: '#dec48e', contour: '#b97b43' },
    linen: { name: 'Linen', paper: '#f1e6ce', land: '#e7d9b5', water: '#dce1cf', park: '#b6c39d', road: '#f7ecd3', major: '#857456', ink: '#494334', accent: '#91643f', building: '#d5c9a9' },
    rosewood: { name: 'Rosewood', paper: '#f7ece7', land: '#ecdad4', water: '#d4bac0', park: '#c6c9b7', road: '#fff8ed', major: '#ab7a77', ink: '#63494f', accent: '#9d435b', building: '#dbc5bc' },
    blueprint: { name: 'Blueprint', paper: '#203e54', land: '#274c64', water: '#1b3549', park: '#36586a', road: '#638699', major: '#dfebdf', ink: '#f2ebd8', accent: '#e4b773', building: '#365b71' },
    moss: { name: 'Moss', paper: '#e9ecdf', land: '#d6ddc5', water: '#b6c9bf', park: '#9bab83', road: '#f6f6e9', major: '#758269', ink: '#334b3b', accent: '#b36538', building: '#c2cbaa' },
    lilac: { name: 'Dusk', paper: '#f0eaf0', land: '#ded8e3', water: '#aaaec6', park: '#bfc7bf', road: '#faf4f1', major: '#9a8ca8', ink: '#49435a', accent: '#a95d58', building: '#ccc3d3' },
    arcade: { name: 'Street level', paper: '#e9e7de', land: '#303a38', water: '#202b2e', park: '#4f6253', road: '#83918a', major: '#ebe8d8', ink: '#293632', accent: '#edb964', building: '#424b45' }
  };
  const sizes = { '8x10': { w: 8, h: 10, label: '8 × 10 in' }, '12x16': { w: 12, h: 16, label: '12 × 16 in' }, '18x24': { w: 18, h: 24, label: '18 × 24 in' } };
  const islandFooters = {"ibiza":"IBIZA · ISLAS PITIUSAS · MAR MEDITERRÁNEO","maui": "MAUI · THE VALLEY ISLE · HAWAIIAN ARCHIPELAGO", "oahu": "OʻAHU · THE GATHERING PLACE · HAWAIIAN ARCHIPELAGO", "kauai": "KAUAʻI · THE GARDEN ISLE · HAWAIIAN ARCHIPELAGO", "hawaii": "HAWAIʻI · THE BIG ISLAND · HAWAIIAN ARCHIPELAGO", "molokai": "MOLOKAʻI · THE FRIENDLY ISLE · HAWAIIAN ARCHIPELAGO", "lanai": "LĀNAʻI · THE PINEAPPLE ISLE · HAWAIIAN ARCHIPELAGO", "niihau": "NIʻIHAU · THE FORBIDDEN ISLE · HAWAIIAN ARCHIPELAGO", "kahoolawe": "KAHOʻOLAWE · THE TARGET ISLE · HAWAIIAN ARCHIPELAGO"};
  const defaults = { v: 1, city: 'miami', theme: 'coastal', size: '12x16', layout: 'atlas', title: 'MIAMI', subtitle: 'DOWNTOWN & BRICKELL · FLORIDA', dedication: 'A place worth keeping.', zoom: 1, offsetX: 0, offsetY: 0, legend: true, compass: true, compassStyle: 'needle', streets: true, districts: true, bathymetry: true, terrain: true, relief: true, coastlines: true, texture: true, climate: false, gazetteer: false, features: true, labelScale: 1, roads: 'all', townDetail: 'all', buildings: false, markers: [], route: [], routes: [], roadWeight: 1 };
  const finite = (v, min, max, fallback) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : fallback;
  const cleanText = (v, n, fallback = '') => typeof v === 'string' ? v.normalize('NFC').replace(/[\u0000-\u001f]/g, '').slice(0, n) : fallback;
  function validTripDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;const date=new Date(value+'T12:00:00Z');return !Number.isNaN(+date)&&date.toISOString().slice(0,10)===value;}
  function tripRange(start,end,locale='en-US'){if(!validTripDate(start)||!validTripDate(end)||end<start)return '';const format=new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});return format.formatRange(new Date(start+'T12:00:00Z'),new Date(end+'T12:00:00Z'));}
  function familyFooter(name,locale='en'){if(locale==='es')return 'Familia '+cleanText(name,40).trim();return cleanText(name,40).replace(/\s+[ʻ‘’']?ohana$/i,'').trim().replace(/\s+/g,' ')+' ʻOhana';}
  function normalize(input = {}) {
    const d = { ...defaults };
    d.city = ['miami', 'paris', 'maui', 'oahu', 'kauai', 'hawaii', 'molokai', 'lanai', 'niihau', 'kahoolawe', 'ibiza', 'custom'].includes(input.city) || Object.hasOwn(editions,input.city) ? input.city : defaults.city;
    if (d.city === 'custom') {
      const l=input.location;
      if(!l || !Number.isFinite(l.lat) || !Number.isFinite(l.lon) || Math.abs(l.lat)>80 || Math.abs(l.lon)>179.8 || ![1000,2000,4000,20116.8,40233.6].includes(l.radius)) throw Error('This custom place is missing valid map coordinates.');
      d.location={lat:Number(l.lat.toFixed(5)),lon:Number(l.lon.toFixed(5)),radius:l.radius,name:cleanText(l.name,60,'MY PLACE'),description:cleanText(l.description,120)};
      d.mapRevision=/^[a-f0-9]{64}$/.test(input.mapRevision||'')?input.mapRevision:'';
    }
    d.theme = Object.hasOwn(themes, input.theme) ? input.theme : defaults.theme;
    d.size = Object.hasOwn(sizes, input.size) ? input.size : defaults.size;
    d.layout = ['atlas', 'gallery'].includes(input.layout) ? input.layout : defaults.layout;
    d.compassStyle = ['rose', 'instrument', 'needle'].includes(input.compassStyle) ? input.compassStyle : defaults.compassStyle;
    for (const k of ['title', 'subtitle', 'dedication']) d[k] = cleanText(input[k], k === 'title' ? 34 : 65, defaults[k]);
    if(Object.hasOwn(islandFooters,d.city))d.subtitle=islandFooters[d.city];
    d.memoryLayout = input.memoryLayout===true;
    d.atlasLabels = input.atlasLabels===true;
    d.atlasPreset = d.city==='maui'&&input.atlasPreset==='maui-highlights'?'maui-highlights':'';
    d.socialFooter = Boolean(d.atlasPreset && input.socialFooter===true);
    d.frameColor=['brown','black','white','natural'].includes(input.frameColor)?input.frameColor:'brown';
    d.paperType = input.paperType==='cotton'?'cotton':'fine-art';
    d.deliveryFormat = ['print','digital','framed','canvas'].includes(input.deliveryFormat)?input.deliveryFormat:'print';
    d.tripStart=validTripDate(input.tripStart)?input.tripStart:'';d.tripEnd=validTripDate(input.tripEnd)?input.tripEnd:'';
    d.dateMode=['resident','arrived'].includes(input.dateMode)?input.dateMode:'trip';
    d.residentYear=/^(19|20|21)\d{2}$/.test(String(input.residentYear||''))?String(input.residentYear):'';
    d.visitDates=d.dateMode==='resident'?(d.residentYear?d.residentYear+'–present':''):d.dateMode==='arrived'?(d.tripStart?tripRange(d.tripStart,d.tripStart,editions[d.city]?.locale)+'–present':''):tripRange(d.tripStart,d.tripEnd,editions[d.city]?.locale)||(d.atlasPreset?curated.name:cleanText(input.visitDates,40,''));
    if(d.atlasPreset&&!d.visitDates)d.visitDates=curated.name;
    if(typeof input.familyName==='string'){d.familyName=cleanText(input.familyName,40).replace(/\s+[ʻ‘’']?ohana$/i,'').trim();d.dedication=d.familyName?familyFooter(d.familyName,editions[d.city]?.locale):d.atlasPreset?'':'';}
    d.zoom = finite(input.zoom, 1, 2.5, 1);
    for (const k of ['offsetX', 'offsetY']) d[k] = finite(input[k], -1, 1, 0);
    d.roads=['none','main','all'].includes(input.roads)?input.roads:(d.city==='maui'?'none':'all');
    d.townDetail=['essential','all'].includes(input.townDetail)?input.townDetail:(d.city==='maui'?'essential':'all');
    d.labelScale = finite(input.labelScale, .55, 1.8, 1);
    d.roadWeight = finite(input.roadWeight, 0.6, 1.8, 1);
    for (const k of ['legend', 'compass', 'buildings', 'streets', 'districts', 'bathymetry', 'terrain', 'relief', 'coastlines', 'texture', 'climate', 'features']) d[k] = typeof input[k] === 'boolean' ? input[k] : defaults[k];
    d.gazetteer=typeof input.gazetteer==='boolean'?input.gazetteer:false;
    if(d.gazetteer)d.climate=false;
    const point = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85;
    d.markers = (Array.isArray(input.markers) ? input.markers : []).slice(0, 10).filter(m => point(m.pos)).map(m => ({ pos: m.pos.slice(), sourceName: cleanText(m.sourceName||m.label,60), label: d.city==='ibiza'?cleanText(m.label,60,'Mi lugar'):formatPlaceName(cleanText(m.label, 60, 'My Place')), description: cleanText(m.description,220), descriptionSources:(Array.isArray(m.descriptionSources)?m.descriptionSources:[]).filter(s=>s&&/^https:\/\//.test(s.url)).slice(0,3).map(s=>({url:cleanText(s.url,500),title:cleanText(s.title,100)})), note: cleanText(m.note,240), icon: Object.hasOwn(icons,m.icon) ? m.icon : 'favorite' }));
    d.route = (Array.isArray(input.route) ? input.route : []).slice(0, 5000).filter(point).map(p => p.slice());
    d.routes = (Array.isArray(input.routes) ? input.routes : []).slice(0, 10).filter(Array.isArray).map(r => r.slice(0, 5000).filter(point).map(p => p.slice()));
    return d;
  }
  const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  const mercator = p => [p[0] * Math.PI / 180, Math.log(Math.tan(Math.PI / 4 + p[1] * Math.PI / 360))];
  // Every consumer selects the same compiled edition, including map hit testing.
  function editionData(data,input={}){const variant=input.legend===false?'map':'atlas';return data.edition?{...data,...data.edition.variants[variant].data}:data;}
  function editionDesign(data,personal,overrides={}){return {...defaults,...data.edition?.variants[personal?'atlas':'map']?.design,...overrides,city:data.id,legend:personal,memoryLayout:personal};}
  // The builder, review editor and marketing exports start with the same product.
  function productDesign(id,meta,personal,overrides={}){
    const input={...defaults,city:id,title:meta.name.toUpperCase(),subtitle:meta.subtitle||'',size:'8x10',theme:personal?meta.theme:(meta.mapTheme||'linen'),roads:'none',townDetail:'essential',labelScale:.75,climate:false,gazetteer:false,...meta.defaults?.[personal?'atlas':'map'],atlasLabels:personal&&overrides.atlasPreset!=='maui-highlights',markers:[],familyName:'',dedication:'',tripStart:'',tripEnd:'',visitDates:'',...overrides,city:id,legend:personal,memoryLayout:personal};
    if(Object.hasOwn(overrides,'dedication')&&!Object.hasOwn(overrides,'familyName'))delete input.familyName;
    return normalize(input);
  }
  function projection(data, input) {
    data=editionData(data,input);
    const d = normalize(input), size = sizes[d.size], w = 900, h = w * size.h / size.w;
    const box = { x: 66, y: d.layout === 'atlas' ? 180 : 66, w: 768, h: h - (d.layout === 'atlas' ? 460 : 430) - ((d.climate && data.climate?.waves || d.gazetteer && data.gazetteer) ? 85 : (d.legend && (d.memoryLayout||d.markers.length>7) ? 185 : 0)) };
    if((data.region==='hawaii'||data.id==='ibiza'||(data.id==='maui'&&!d.markers.length))&&!d.legend)box.h=h-330;
    const sw = mercator(data.bounds.slice(0, 2)), ne = mercator(data.bounds.slice(2));
    const scale = ((data.fit==='contain'||(data.id==='maui'&&!d.legend&&!d.markers.length))?Math.min:Math.max)(box.w / (ne[0] - sw[0]), box.h / (ne[1] - sw[1])) * d.zoom * (data.id==='kahoolawe'&&!d.legend?1.07:1) * (data.sideTownLabels ? .96 : 1);
    const cx = (sw[0] + ne[0]) / 2, cy = (sw[1] + ne[1]) / 2;
    const limitX = Math.max(0, ((ne[0] - sw[0]) * scale - box.w) / (2 * box.w));
    const limitY = Math.max(0, ((ne[1] - sw[1]) * scale - box.h) / (2 * box.h));
    const offsetX = Math.max(-limitX, Math.min(limitX, d.offsetX)), offsetY = Math.max(-limitY, Math.min(limitY, d.offsetY));
    const project = p => { const q = mercator(p); return [box.x + box.w / 2 + (q[0] - cx) * scale + offsetX * box.w, box.y + box.h / 2 - (q[1] - cy) * scale + offsetY * box.h]; };
    const unproject = p => { const x = (p[0] - box.x - box.w / 2 - offsetX * box.w) / scale + cx, y = -(p[1] - box.y - box.h / 2 - offsetY * box.h) / scale + cy; return [x * 180 / Math.PI, (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI]; };
    return { w, h, box, scale, offsetX, offsetY, project, unproject };
  }
  // Compact north marks sit in the paper margin, never over someone's places.
  function compassRose(t, style, x, y, scale=1) {
    if(style==='engraved')return `<g transform="translate(${x},${y})${scale!==1?` scale(${scale})`:''}" aria-label="Engraved north compass" fill="${t.ink}" stroke="${t.ink}" stroke-width=".55"><circle r="17" fill="none"/><circle r="20" fill="none" stroke-width=".25"/><path d="M0-26L-3 0 0-4ZM0-26L3 0 0-4ZM0 22L-2 0 0 3ZM-23 0L0-2-3 0ZM23 0L0 2 3 0Z"/><path d="M0-26L3 0 0-4ZM0 22L2 0 0 3ZM-23 0L0 2-3 0ZM23 0L0-2 3 0Z" fill="${t.paper}"/><circle r="2" fill="${t.paper}"/><text y="-32" text-anchor="middle" stroke="none" font-family="Baskerville,Georgia,serif" font-size="10" font-style="italic">N</text></g>`;
    let art = `<g transform="translate(${x},${y})" aria-label="North-facing ${style} compass"><text y="-28" text-anchor="middle" font-size="12" font-weight="700">N</text>`;
    if (style === 'instrument') art += `<circle r="22" stroke="${t.ink}" stroke-width=".7" fill="none"/><path d="M-27,0H-17M17,0H27M0,17V25" stroke="${t.ink}"/>`;
    if (style === 'rose') art += `<path d="M-24,0L0,-5L24,0L0,5ZM0,24L-5,0H5Z" fill="${t.paper}" stroke="${t.ink}" stroke-width=".8"/>`;
    art += `<path d="M0,-21L-7,14L0,9Z" fill="${t.ink}"/><path d="M0,-21L7,14L0,9Z" fill="${t.paper}" stroke="${t.ink}" stroke-width=".9"/></g>`;
    return art;
  }
  function scaleKey(p, unit='meters', maxPixels=145) {
    const center = p.unproject([p.box.x + p.box.w / 2, p.box.y + p.box.h / 2]);
    const metersPerPixel = 6371000 * Math.cos(center[1] * Math.PI / 180) / p.scale;
    const unitMeters=unit==='miles'?1609.344:1;
    const max = metersPerPixel * maxPixels / unitMeters, power = 10 ** Math.floor(Math.log10(max));
    const meters = [1, 2, 5, 10].map(v => v * power).filter(v => v <= max).pop() || power / 2;
    return { meters:meters*unitMeters, value:meters, length: meters*unitMeters / metersPerPixel };
  }
  function borderCoordinates(p, t, cleanType=false) {
    const {box, unproject, project} = p, sw = unproject([box.x, box.y + box.h]), ne = unproject([box.x + box.w, box.y]);
    let art = `<g aria-label="Latitude and longitude border" font-family="${cleanType?'Georgia,serif':'Baskerville,Georgia,serif'}" font-style="normal" font-size="${cleanType?9.5:9}" fill="${t.ink}" stroke="none"><rect x="${box.x - 4}" y="${box.y - 4}" width="${box.w + 8}" height="${box.h + 8}" fill="none" stroke="${t.ink}" stroke-width=".7"/><rect x="${box.x-7}" y="${box.y-7}" width="${box.w+14}" height="${box.h+14}" fill="none" stroke="${t.ink}" stroke-width=".35"/>`;
    // Equal angular intervals, anchored to geographic minutes rather than page fractions.
    const spanMinutes=Math.max(ne[0]-sw[0],ne[1]-sw[1])*60;
    const major=[.2,.5,1,2,5,10,15,30,60,120,300,600,1200].find(v=>v>=spanMinutes/6)||1800;
    const minor=major===15?5:major/5;
    art+=`<title>Geographic border: alternating divisions of ${minor} arcminutes; coordinate labels every ${major} arcminutes.</title>`;
    const format=(v,axis)=>{const total=Math.round(Math.abs(v)*3600),deg=Math.floor(total/3600),minutes=Math.floor(total%3600/60),seconds=total%60;return `${deg}°${String(minutes).padStart(2,'0')}′${seconds?String(seconds).padStart(2,'0')+'″':''}${cleanType?' ':''}${axis===0?(v<0?'W':'E'):(v<0?'S':'N')}`;};
    for(const axis of [0,1]){
      const low=sw[axis]*60,high=ne[axis]*60,coord=v=>axis===0?project([v/60,sw[1]])[0]:project([sw[0],v/60])[1];
      for(let k=Math.floor(low/minor);k*minor<high;k++){
        if(((k%2)+2)%2)continue;
        const from=Math.max(low,k*minor),to=Math.min(high,(k+1)*minor),a=coord(from),b=coord(to);
        if(axis===0)art+=`<path data-border-axis="longitude" data-from-minutes="${from}" data-to-minutes="${to}" d="M${a},${box.y-4}H${b}M${a},${box.y+box.h+4}H${b}" stroke="${t.ink}" stroke-width="1.4"/>`;
        else art+=`<path data-border-axis="latitude" data-from-minutes="${from}" data-to-minutes="${to}" d="M${box.x-4},${a}V${b}M${box.x+box.w+4},${a}V${b}" stroke="${t.ink}" stroke-width="1.4"/>`;
      }
      for(let k=Math.ceil(low/major);k*major<high;k++){
        const value=k*major/60,q=coord(k*major),label=format(value,axis);
        if(axis===0){if(q<box.x+25||q>box.x+box.w-25)continue;art+=`<path data-coordinate="${value}" data-axis="longitude" d="M${q},${box.y-4}v-6M${q},${box.y+box.h+4}v6" stroke="${t.ink}"/><text x="${q}" y="${box.y-15}" text-anchor="middle">${label}</text><text x="${q}" y="${box.y+box.h+22}" text-anchor="middle">${label}</text>`;}
        else{if(q<box.y+25||q>box.y+box.h-25)continue;for(const[x,dir]of[[box.x-4,-1],[box.x+box.w+4,1]])art+=`<path data-coordinate="${value}" data-axis="latitude" d="M${x},${q}h${dir*6}" stroke="${t.ink}"/><text transform="translate(${x+dir*19},${q}) rotate(-90)" text-anchor="middle">${label}</text>`;}
      }
    }
    return art + '</g>';
  }
  // Label anchors identify real water bodies; names are never clamped into another location.
  // Geographic references: NOAA Coast Pilot 10, chapter 9; PacIOOS Ocean Atlas.
  function marineLabels(data,d,p,t,reservations){
    if(!data.marineLabels&&data.id!=='maui'&&data.region!=='hawaii')return '';
    const names=d.atlasPreset?[]:data.marineLabels?[...data.marineLabels]:[
      ['Pailolo Channel',data.id==='maui'&&d.memoryLayout?[-156.735,21.015]:[-156.72,21.065],data.id==='maui'&&d.memoryLayout?-52:-22,data.id==='maui'&&d.memoryLayout?10:12,data.id==='maui'&&d.memoryLayout?1:1.6],
      ['ʻAuʻau Channel',data.id==='lanai'?[-156.782,20.842]:[-156.754,20.785],-83,12,1.8],
      ['ʻAlalākeiki Channel',data.id==='maui'?[-156.515,20.609]:data.id==='kahoolawe'?[-156.503,20.61]:[-156.50,20.605],data.id==='maui'?50:data.id==='kahoolawe'?0:-65,data.id==='maui'?8.5:10,data.id==='maui'?.3:.7],
      ['Kealaikahiki Channel',data.id==='maui'&&d.memoryLayout?[-156.82,20.63]:[-156.81,20.48],-38,10,1.1],
      ['Kalohi Channel',data.id==='maui'?[-156.855,21.005]:[-156.985,20.99],-9,data.id==='maui'?10:12,data.id==='maui'?1:1.5],
      ['Kaʻiwi Channel',data.id==='oahu'?[-157.68,21.235]:[-157.35,21.18],-28,12,1.5],
      ['ʻAlenuihāhā Channel',data.id==='maui'&&d.memoryLayout?[-156.08,20.555]:[-155.97,20.285],data.id==='maui'&&d.memoryLayout?-18:-27,data.id==='maui'&&d.memoryLayout?10:12,data.id==='maui'&&d.memoryLayout?.9:1.3],
      ['Kaulakahi Channel',data.id==='kauai'?[-159.79,21.92]:data.id==='niihau'?[-160.04,22.005]:[-159.91,21.95],-45,11,1.1],
      ['Kaʻieʻie Waho Channel',data.id==='oahu'?[-158.22,21.73]:data.id==='kauai'?[-159.38,21.85]:[-159.02,21.76],-28,11,1.1],
      ['Māʻalaea Bay',[-156.50,20.735],-8,8,.3],
      ['Kahului Bay',[-156.475,20.95],-8,8,.3],
      ['Hilo Bay',[-155.06,19.77],-12,10,.7],
      ['Kāneʻohe Bay',[-157.80,21.465],-43,10,.7],
      ['Hanalei Bay',[-159.507,22.218],-8,10,.7]
    ];
    const openOcean={maui:[[-156.05,21.055],[-156.25,20.45]],oahu:[[-157.90,21.78],[-158.12,21.17]],kauai:[[-159.55,22.30],[-159.55,21.80]],hawaii:[[-155.05,20.35],[-156.08,19.4]],molokai:[[-157.05,21.40]],lanai:[[-157.06,20.74]],niihau:[[-160.22,22.03]],kahoolawe:[[-156.62,20.48]]};
    const atlasOcean={maui:[-156.06,21.00],oahu:[-157.78,21.64],kauai:[-159.36,22.235],hawaii:[-154.86,19.5],molokai:[-157.07,21.27],lanai:[-157.06,20.74],niihau:[-160.28,22.04],kahoolawe:[-156.62,20.49]};
    for(const pos of d.atlasPreset?[]:d.memoryLayout?[atlasOcean[data.id]].filter(Boolean):openOcean[data.id]||[])names.push(['Pacific Ocean',pos,0,d.memoryLayout?12:14,d.memoryLayout?1.4:2.2]);
    if(d.memoryLayout&&!d.atlasPreset){const edges={maui:[.82,.16],oahu:[.85,.23],kauai:[.84,.17],hawaii:[.86,.66],molokai:[.43,.13],lanai:[.15,.8],niihau:[.12,.55],kahoolawe:[.48,.9]};const e=edges[data.id];if(e)for(const dx of [0,-.04,.04])names.push(['Pacific Ocean',p.unproject([p.box.x+p.box.w*(e[0]+dx),p.box.y+p.box.h*e[1]]),0,12,1.4]);}
    if(data.id==='lanai'&&!d.memoryLayout)names.unshift(['Kalohi Channel',[-156.92,21.01],-8,11,1.2]);
    const insideRing=(pt,ring)=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>pt[1])!==(b[1]>pt[1])&&pt[0]<(b[0]-a[0])*(pt[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;};
    const land=(data.landPolygons||[]).map(rings=>rings.map(ring=>ring.map(p.project)));
    const onLand=pt=>land.some(r=>insideRing(pt,r[0])&&!r.slice(1).some(h=>insideRing(pt,h)));
    let oceans=0;
    let art='<g aria-label="Channels and bays" fill="'+t.ink+'">';
    for(const[name,pos,originalAngle,size,spacing]of names){
      const straight=d.mauiPersonalLabels&&name.includes('Channel'),angle=straight?0:originalAngle;
      if(name==='Pacific Ocean'&&oceans>=(d.memoryLayout?1:2))continue;
      const atlasOffsets=straight?({'Pailolo Channel':[[25,-7],[22,-15],[15,-15],[30,-15],[45,-15],[60,-15],[75,-15],[30,-25],[45,-25],[60,-25],[75,-25],[90,-25],[100,-35]],'Kalohi Channel':[[0,40],[10,45],[20,50],[0,60],[20,65]],'ʻAuʻau Channel':[[0,-42],[-10,-35],[0,-28],[10,-20],[20,-20]],'ʻAlalākeiki Channel':[[12,22],[18,18],[10,28]]}[name]||[]):[];
      const anchor=p.project(pos),offsets=atlasOffsets.concat(name.includes('Channel')?[[0,0],[-14,0],[14,0],[0,-14],[0,14],[-24,-14],[24,14],[-24,14],[24,-14]]:[[0,0],[-5,0],[5,0],[0,-5],[0,5]]);
      for(const [ox,oy]of offsets){const x=anchor[0]+ox,y=anchor[1]+oy,width=lettering.measure(name,size,'italic',spacing),rad=angle*Math.PI/180,c=Math.cos(rad),sn=Math.sin(rad),glyphs=[];let cursor=-width/2;
      for(const letter of name){const advance=lettering.measure(letter,size,'italic',0),dx=cursor+advance/2,dy=name==='Pacific Ocean'||straight?0:dx*dx*.0009;glyphs.push({letter,dx,dy,px:x+dx*c-dy*sn,py:y+dx*sn+dy*c});cursor+=advance+spacing;}
      const rect={x:Math.min(...glyphs.map(g=>g.px))-size,y:Math.min(...glyphs.map(g=>g.py))-size,w:0,h:0};rect.w=Math.max(...glyphs.map(g=>g.px))+size-rect.x;rect.h=Math.max(...glyphs.map(g=>g.py))+size/2-rect.y;
      if(rect.x<p.box.x+12||rect.y<p.box.y+14||rect.x+rect.w>p.box.x+p.box.w-12||rect.y+rect.h>p.box.y+p.box.h-12)continue;
      if(glyphs.some(g=>reservations.some(a=>g.px+size/2>a.x-3&&g.px-size/2<a.x+a.w+3&&g.py>a.y-3&&g.py-size<a.y+a.h+3)))continue;
      if(glyphs.some(g=>onLand([g.px,g.py])||onLand([g.px,g.py-size])))continue;
      reservations.push(rect);
      if(name==='Pacific Ocean')oceans++;
      art+=`<g aria-label="${escape(name)}" data-marine-label="${escape(name)}" transform="translate(${x},${y}) rotate(${angle})" opacity=".82"><title>${escape(name)}</title>`;
      for(const g of glyphs)art+=`<g transform="translate(${g.dx},${g.dy}) rotate(${(name==='Pacific Ocean'||straight?0:Math.atan(g.dx*.0018)*180/Math.PI)})">`+lettering.paths(g.letter,0,0,size,'italic',t.ink,t.water,1.6)+'</g>';
      art+='</g>';break;
      }
    }
    return art+'</g>';
  }
  function blendInk(a,b,f){return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-f)+parseInt(b.slice(i,i+2),16)*f).toString(16).padStart(2,'0')).join('');}
  function waterInk(t){
    const light=c=>[.2126,.7152,.0722].reduce((n,w,i)=>n+w*parseInt(c.slice(i*2+1,i*2+3),16),0);
    return Math.abs(light(t.ink)-light(t.water))<55&&Math.abs(light(t.paper)-light(t.water))>Math.abs(light(t.ink)-light(t.water))?t.paper:t.ink;
  }
  function contourInk(t,kind){
    // Water and terrain get distinct inks drawn only from the selected palette.
    if(kind==='ocean')return t.contour||blendInk(t.water,waterInk(t),.5);
    return blendInk(t.major,t.accent,.38);
  }
  function penLeader(start,end,color,seed,lane=0,opacity=.55){
    const dx=end[0]-start[0],dy=end[1]-start[1],direction=Math.sign(dx)||1;
    const reach=Math.max(12,Math.abs(dx)),bend=Math.min(reach*.52,62+lane*3);
    const c1=[start[0]+direction*bend,start[1]],c2=[end[0]-direction*Math.min(reach*.42,75),end[1]];
    const n=Math.max(32,Math.ceil((Math.abs(dx)+Math.abs(dy))/1.1)),points=[];
    for(let i=0;i<=n;i++){const u=i/n,v=1-u;points.push([v*v*v*start[0]+3*v*v*u*c1[0]+3*v*u*u*c2[0]+u*u*u*end[0],v*v*v*start[1]+3*v*v*u*c1[1]+3*v*u*u*c2[1]+u*u*u*end[1]]);}
    const upper=[],lower=[],holes=[];
    for(let i=0;i<=n;i++){
      const p=points[i],prev=points[Math.max(0,i-1)],next=points[Math.min(n,i+1)],vx=next[0]-prev[0],vy=next[1]-prev[1],len=Math.hypot(vx,vy)||1,nx=-vy/len,ny=vx/len,u=i/n;
      // <0.1 map-unit lateral variation, faded to zero at geographic endpoints.
      const wobble=(Math.sin(i*1.731+seed)*.044+Math.sin(i*.29+seed)*.033)*Math.sin(Math.PI*u);
      const half=.29*(.92+.10*Math.sin(i*.41+seed)+.05*Math.sin(i*1.13))*(.82+.18*Math.sin(Math.PI*u));
      upper.push([p[0]+nx*(wobble+half),p[1]+ny*(wobble+half)]);lower.push([p[0]+nx*(wobble-half),p[1]+ny*(wobble-half)]);
      // Sparse pinholes emulate dry ink at print magnification, never break the line.
      if(i>3&&i<n-3&&(i+seed)%13===0){const x=p[0]+nx*wobble,y=p[1]+ny*wobble,r=.075;holes.push(`M${(x-r).toFixed(3)},${y.toFixed(3)}a${r},${r} 0 1 0 ${r*2},0a${r},${r} 0 1 0 ${-r*2},0Z`);}
    }
    const outline='M'+upper.concat(lower.reverse()).map(p=>p.map(n=>n.toFixed(3)).join(',')).join('L')+'Z'+holes.join('');
    return `<path data-pen-leader="true" data-leader-start="${start.join(',')}" data-leader-end="${end.join(',')}" d="${outline}" fill="${color}" fill-rule="evenodd" opacity="${opacity}"/>`;
  }
  function sideTownLabels(data,d,p,t,reservations){
    if(!d.districts)return '';
    const ink=waterInk(t);
    const towns=(data.labels||[]).filter(l=>l.kind==='Populated Place'&&(!data.sideTownNames||data.sideTownNames.includes(l.name)));
    const names={'Sant Antoni de Portmany':['Sant Antoni','de Portmany'],'Santa Eulària des Riu':['Santa Eulària','des Riu'],'Sant Josep de sa Talaia':['Sant Josep','de sa Talaia'],'Sant Joan de Labritja':['Sant Joan','de Labritja'],'Santa Gertrudis de Fruitera':['Santa Gertrudis','de Fruitera'],'Santa Agnès de Corona':['Santa Agnès','de Corona'],'Sant Miquel de Balansat':['Sant Miquel','de Balansat'],'Sant Rafel de sa Creu':['Sant Rafel','de sa Creu'],'Sant Jordi de ses Salines':['Sant Jordi','de ses Salines']};
    const west=new Set(['Santa Agnès de Corona','Sant Antoni de Portmany','Sant Josep de sa Talaia','Sant Rafel de sa Creu','Es Cubells','Sant Jordi de ses Salines']);
    let lines='',labels='';
    const stackCenter=towns.reduce((sum,l)=>sum+p.project(l.pos)[1],0)/Math.max(1,towns.length);
    for(const left of [true,false]){
      const items=towns.filter(l=>west.has(l.name)===left).map(l=>({...l,point:p.project(l.pos)})).sort((a,b)=>a.point[1]-b.point[1]);
      const top=p.box.y+38,bottom=p.box.y+p.box.h-38,gap=34;
      const mean=stackCenter;
      const firstY=Math.max(top,Math.min(bottom-(items.length-1)*gap,mean-(items.length-1)*gap/2));
      const ys=items.map((l,i)=>data.geographicGroups?Math.max(top,Math.min(bottom,l.point[1])):firstY+i*gap);
      if(data.geographicGroups){for(let i=1;i<ys.length;i++)ys[i]=Math.max(ys[i],ys[i-1]+32);if(ys.length&&ys.at(-1)>bottom){ys[ys.length-1]=bottom;for(let i=ys.length-2;i>=0;i--)ys[i]=Math.min(ys[i],ys[i+1]-32);}}
      items.forEach((l,i)=>{
        const y=ys[i],x=left?p.box.x+12:p.box.x+p.box.w-112,anchor='start';
        const rows=names[l.name]||[l.name],rowWidths=rows.map((v,j)=>lettering.measure(v,j?9:12,j?'italic':'regular',j?.35:.1)),width=Math.max(...rowWidths),edge=left?x+rowWidths[0]+3:x-3,leaderY=y+(rows.length===1?-.5:-5);
        const [ax,ay]=l.point;
        lines+=`<g data-town-callout="${escape(l.name)}">`+penLeader([edge,leaderY],[ax,ay],ink,i+(left?11:37),i,data.geographicGroups?.36:.55)+`<circle cx="${ax}" cy="${ay}" r="1.8" fill="${ink}" stroke="${t.land}" stroke-width=".7"/></g>`;
        const first=y+(rows.length===1?3.5:-1);
        labels+=`<g data-side-town-label="${escape(l.name)}" data-label-side="${left?'left':'right'}" data-label-center="${y}" filter="url(#ibiza-letter-ink)">`+rows.map((row,j)=>`<text x="${x}" y="${first+j*12}" text-anchor="${anchor}" textLength="${rowWidths[j]}" lengthAdjust="spacingAndGlyphs" font-family="Baskerville,Georgia,serif" font-size="${j?9:12}" font-style="${j?'italic':'normal'}" letter-spacing="${j?.35:.1}" fill="${ink}" stroke="${t.water}" stroke-width="3" paint-order="stroke">${escape(row)}</text>`).join('')+'</g>';
        reservations.push({x:x-3,y:first-11,w:width+6,h:rows.length*12});
      });
    }
    // A restrained sea title occupies open water, away from the settlement rails.
    const sx=p.box.x+p.box.w*(d.memoryLayout?.23:.73),sy=p.box.y+p.box.h*(d.memoryLayout?.16:.87);
    labels+=`<text x="${sx}" y="${sy}" text-anchor="middle" font-family="Baskerville,Georgia,serif" font-size="16" font-style="italic" letter-spacing="2" fill="${ink}" opacity=".65">Mar Mediterráneo</text>`;
    return '<g aria-label="Localidades de Ibiza" opacity="'+(data.labelOpacity||1)+'">'+lines+labels+'</g>';
  }
  function mapLabels(data, d, p, t, referenceBadges=[], labelReservations=[]) {
    if(data.sideTownLabels){const side=sideTownLabels(data,d,p,t,labelReservations);return side+mapLabels({...data,sideTownLabels:false,labels:(data.labels||[]).filter(l=>l.kind!=='Populated Place'||data.inlineTownNames?.includes(l.name)).map(l=>l.kind==='Populated Place'?{...l,contextSize:10,priority:1}:l)},d,p,t,referenceBadges,labelReservations);}
    const { box, project } = p, occupied = [];
    // Reserve the actual customer locations before placing optional base lettering.
    if(d.memoryLayout)occupied.push(...d.markers.map(m=>{const [x,y]=project(m.pos);return {x:x-20,y:y-20,w:40,h:40};}));
    if(data.hachures && d.districts){const [x,y]=project([-156.25,20.708055]);occupied.push({x:x+14,y:y-22,w:125,h:30});}

    occupied.push(...referenceBadges.map(b=>({x:b.x-17,y:b.y-12,w:34,h:24})));
    if(data.id==='ibiza')occupied.push(...labelReservations);
    const inside = r => r.x>box.x+10 && r.x+r.w<box.x+box.w-10 && r.y>box.y+10 && r.y+r.h<box.y+box.h-10;
    const place = r => { if (!inside(r) || occupied.some(a=>r.x<a.x+a.w+2.5&&r.x+r.w+2.5>a.x&&r.y<a.y+a.h+2.5&&r.y+r.h+2.5>a.y)) return false; occupied.push(r); return true; };
    const dark = ['arcade','night','blueprint'].includes(d.theme), ink = dark ? t.paper : t.ink;
    const landRings = (data.landPolygons || []).map(rings=>rings.map(r=>r.map(project)));
    const inRing = (x,y,ring) => { let hit=false; for(let i=0,j=ring.length-1;i<ring.length;j=i++) { const a=ring[i],b=ring[j]; if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit; } return hit; };
    const onLand = (x,y) => landRings.some(r=>inRing(x,y,r[0])&&!r.slice(1).some(h=>inRing(x,y,h)));
    const shoreRings=landRings.map(r=>r[0].filter((p,i,ring)=>i===0||i===ring.length-1||Math.hypot(p[0]-ring[i-1][0],p[1]-ring[i-1][1])>1||i%4===0));
    const nearestShore=(x,y)=>{let best={distance:Infinity,x,y};for(const ring of shoreRings)for(let i=1;i<ring.length;i++){const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dy=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),qx=a[0]+u*dx,qy=a[1]+u*dy,distance=Math.hypot(x-qx,y-qy);if(distance<best.distance)best={distance,x:qx,y:qy};}return best;};
    const coastalNames=new Set(['Lāhainā','Kāʻanapali','Kīhei','Kahului','Pāʻia','Lower Pāʻia','Wailea','Mākena','Kapalua','Nāpili','Kahana','Honokōwai','Olowalu','Launiupoko','Kahakuloa','Honokōhau','Waiheʻe','Waiʻehu','Paukūkalo','Kūʻau','Keʻanae','Wailua','Nāhiku','Hāna','Hāmoa','Kīpahulu','Kaupō','Keawakapu','Kanahena','Keoneʻōʻio']);
    let art = `<g aria-label="Map labels" font-family="Palatino Linotype, Palatino, Book Antiqua, Georgia, serif" fill="${ink}" stroke="${t.land}" paint-order="stroke" stroke-linejoin="round">`;
    const selected=new Set(['Olinda','Spreckelsville','Keālia Pond','Mākena','Olowalu','Launiupoko','Māʻalaea','Kīpahulu','Pukalani','Waikapū','Honokōwai','Waiheʻe','Kula','Nāpili','Kahana','Honokōhau','Kūʻau','Pauwela','Huelo','Nāhiku','Hāmoa','Kaupō','ʻUlupalakua','Keawakapu','Kanahena','Keoneʻōʻio','Paukūkalo','Waiʻehu']);
    const downtownPaia=(data.labels||[]).find(l=>l.name==='Lower Pāʻia');
    const labels=(data.labels||[]).filter(l=>!(d.mauiPersonalLabels&&l.name==='Kanahena')).filter(l=>l.name!=='Lower Pāʻia'&&l.name!=='Paukūkalo'&&!(d.gazetteer&&['Spreckelsville','Keālia Pond','Olinda'].includes(l.name))).map(l=>l.name==='Pāʻia'&&downtownPaia?{...l,pos:downtownPaia.pos}:l).filter(l=>!(d.features&&!d.gazetteer&&l.name==='Māʻalaea')).map(l=>selected.has(l.name)?{...l,essential:true,priority:Math.min(l.priority,1)}:l);
    if(d.features)for(const feature of data.cartographicFeatures||[]){
      const existing=labels.findIndex(l=>l.name===feature.name);
      if(existing>=0)labels.splice(existing,1);
      labels.push({...feature});
    }
    if(d.features&&!d.gazetteer)for(const feature of data.gazetteer||[]){
      if(feature.kind==='community'||feature.name==='Haleakalā NP · Summit visitor center')continue;
      // The beach and park share this small stretch of coast. Label them once,
      // rather than forcing either name north toward Mākena village.
      if(feature.name==='Mākena State Park'&&d.markers.some(m=>/^(Oneloa Beach|Big Beach)$/.test(m.label)&&m.pos[1]<20.65&&m.pos[1]>20.62))continue;
      const shortNames={'Māʻalaea Harbor':['Māʻalaea Harbor',''],'Waiʻānapanapa State Park':['Waiʻānapanapa','State Park'],'ʻĪao Valley State Monument':['ʻĪao Valley','State Monument'],'Mākena State Park':['Mākena','State Park'],'Halekiʻi-Pihana Heiau State Monument':['Halekiʻi–Pihana','Heiau · State Monument'],'Polipoli Spring State Recreation Area':['Polipoli Spring','State Recreation Area'],'Haleakalā NP · Summit visitor center':['Summit visitor center','Haleakalā National Park'],'Haleakalā NP · Kīpahulu visitor center':['Kīpahulu visitor center','Haleakalā National Park']};
      const [name,sublabel]=shortNames[feature.name]||[feature.name,''];
      labels.push({...feature,name,sublabel,type:'district',priority:1.5,essential:true,feature:feature.kind==='harbor'?'anchor':'text'});
    }
    if(data.id==='kahoolawe')labels.push({name:'Molokini',pos:[-156.4967,20.6313],type:'district',natural:true,essential:true,priority:-4});
    if(data.id==='maui'){
      // Summit point is the registered NPS-referenced Maui Highlights anchor.
      if(d.mauiPersonalLabels)labels.push({name:'Haleakalā Summit',pos:[-156.252652,20.70985],type:'district',natural:true,essential:true,priority:-40,contextSize:11});
      labels.push({name:'Molokini',pos:[-156.4967,20.6313],type:'district',natural:true,essential:true,priority:1.2});
      labels.push({name:'OGG',pos:[-156.4305,20.8986],type:'district',essential:true,priority:1.2,airport:true});
      for(const m of d.memoryLayout?[]:d.markers)if(m.label!=='Kapalua Bay'&&(/beach|bay|pond|cove|shore/i.test(m.label)||['beach','bay','lava','turtle'].includes(m.icon))){
        const makenaBeach=/^(Oneloa Beach|Big Beach)$/.test(m.label)&&m.pos[1]<20.65&&m.pos[1]>20.62;
        if(!labels.some(l=>l.name===m.label||(Math.abs(l.pos[0]-m.pos[0])<.00001&&Math.abs(l.pos[1]-m.pos[1])<.00001)))labels.push({name:m.label,pos:m.pos,type:'district',natural:true,essential:true,priority:makenaBeach?-10:1.25,memoryPlace:true,...(makenaBeach?{sublabel:'Mākena State Park',makenaBeach:true}:{})});
      }
    }
    if(!d.memoryLayout&&data.region==='hawaii')for(const m of d.markers){if(!labels.some(l=>l.name===m.label||(Math.abs(l.pos[0]-m.pos[0])<.00001&&Math.abs(l.pos[1]-m.pos[1])<.00001)))labels.push({name:m.label,pos:m.pos,type:'district',natural:true,essential:true,priority:-1,memoryPlace:true});}
    if(data.region==='hawaii')for(const context of data.contextIslands||[]){
      if(data.id==='molokai'&&['Maui','Lānaʻi'].includes(context.name)||data.id==='kahoolawe'&&context.name==='Maui')continue;
      const [cx,cy]=project(context.pos);
      if(cx<box.x-180||cx>box.x+box.w+180||cy<box.y-180||cy>box.y+box.h+180)continue;
      const x=Math.max(box.x+50,Math.min(box.x+box.w-50,cx)),y=Math.max(box.y+24,Math.min(box.y+box.h-24,cy));
      if(onLand(x,y))labels.push({name:context.name,pos:p.unproject([x,y]),type:'district',natural:true,feature:'text',essential:true,priority:-3,contextSize:16});
    }
    const westOrder=['Kapalua','Nāpili','Kahana','Honokōwai','Kāʻanapali','Lāhainā','Launiupoko','Olowalu'];
    const requestedOrder=['Kahului','Wailuku','OGG','Spreckelsville','Makawao','Olinda','Pukalani','Kahakuloa','Honokōhau','Māʻalaea Harbor','Waiʻehu','Waiheʻe','Pāʻia','Kūʻau','Mākena','Keālia Pond'];
    const placementRank=l=>l.name==='ʻĪao Valley'?-28.5:data.id==='maui'&&requestedOrder.includes(l.name)?requestedOrder.indexOf(l.name)-30:data.id==='maui'&&westOrder.includes(l.name)?westOrder.indexOf(l.name)-20:(l.priority??2);
    if (d.districts) for(const label of labels.sort((a,b)=>placementRank(a)-placementRank(b)||(b.population||0)-(a.population||0))) {
      if(d.gazetteer && data.gazetteer?.some(g=>g.placeName===label.name))continue;
      if(label.type!=='district' || (d.townDetail==='essential' && label.essential===false))continue;
      const [x,y]=project(label.pos), name=label.name, hierarchy=label.population>=20000?1.3:label.population>=10000?1.15:label.priority===0?1.12:label.priority===1?.95:.8, size=label.contextSize|| (label.makenaBeach||name==='Molokini'?10.2:label.airport?8.5:name==='Keālia Pond'?9*d.labelScale:label.feature?9.5:Math.max(10.2, (hierarchy>=1.1?16:13)*d.labelScale)), fontStyle=label.feature||label.natural?'italic':hierarchy>=1.1?'bold':'regular', width=Math.max(lettering?lettering.measure(name,size,fontStyle,.15):Array.from(name).length*size*.6,(label.sublabel||'').length*7*.46), labelHeight=label.sublabel?size+8:size*1.4;
      const inkBox=lettering&&!label.sublabel?lettering.bounds(name,size,fontStyle,.15):{x:-width/2,y:-size,w:width,h:labelHeight};
      const labelRect=(lx,ly)=>({x:lx+inkBox.x,y:ly+inkBox.y,w:inkBox.w,h:inkBox.h});
      const centredBaseline=y-inkBox.y-inkBox.h/2;
      if(label.feature&&label.feature!=='text'&&labelReservations.some(r=>x+7>r.x&&x-7<r.x+r.w&&y+9>r.y&&y-7<r.y+r.h))continue;
      // Point lettering stays attached to its settlement. See references.html:
      // Geoscience Australia §5.3–5.4 and Axis Maps, Labeling.
      let positions=[
        [x+3.5-inkBox.x,centredBaseline],[x-3.5-inkBox.x-inkBox.w,centredBaseline],
        [x+3.5-inkBox.x,y-2-inkBox.y-inkBox.h],[x+3.5-inkBox.x,y+2-inkBox.y],
        [x-3.5-inkBox.x-inkBox.w,y-2-inkBox.y-inkBox.h],[x-3.5-inkBox.x-inkBox.w,y+2-inkBox.y],
        [x-inkBox.x-inkBox.w/2,y-3.5-inkBox.y-inkBox.h],[x-inkBox.x-inkBox.w/2,y+3.5-inkBox.y]];
      for(const gap of (d.mauiPersonalLabels&&name==='Haleakalā Summit'?[24,28,32]:[5,7,9,10]))positions.push([x+gap-inkBox.x,centredBaseline],[x-gap-inkBox.x-inkBox.w,centredBaseline],[x-inkBox.x-inkBox.w/2,y-gap-inkBox.y-inkBox.h],[x-inkBox.x-inkBox.w/2,y+gap-inkBox.y]);
      if((label.feature&&label.feature!=='text')||label.memoryPlace)positions.push([x,y-size*2],[x,y+size*2], [x-width/2-12,y], [x+width/2+12,y],...[2.5,-2.5,4,-4,6,-6].flatMap(dy=>[-.5,0,.5].map(dx=>[x+width*dx,y+size*dy])));
      const keepInland=data.id==='maui'&&['Spreckelsville','Makawao','Wailuku','Olinda'].includes(name);

      if(label.feature==='text')for(const gap of [3,5,8])for(const fraction of [0,.25,.5,.75,1])positions.push([x-inkBox.x-inkBox.w*fraction,y-gap-inkBox.y-inkBox.h],[x-inkBox.x-inkBox.w*fraction,y+gap-inkBox.y]);
      if(name==='ʻĪao Valley')positions=[-2,-8,-14,-20,-26,8,14,20].map(dy=>[x-4-inkBox.x-inkBox.w,y+dy]);
      if(label.airport)positions=[[x,y-6],[x-10-inkBox.w/2,y+2],[x,y+12],...positions];
      if(name==='Molokini')positions=[5,8,10,12].flatMap(gap=>data.id==='kahoolawe'?[[x-gap-inkBox.x-inkBox.w,y-9],[x-gap-inkBox.x-inkBox.w,y-5]]:[[x-gap-inkBox.x-inkBox.w,centredBaseline],[x-gap-inkBox.x-inkBox.w,y-5]]);
      if(label.feature==='text'&&name==='Mākena')positions=[[x-inkBox.x-inkBox.w-4,y-3],...positions];
      const shore=landRings.length?nearestShore(x,y):null,coastal=data.region!=='hawaii'&&name!=='Molokini'&&label.feature!=='text'&&!label.memoryPlace&&!label.airport&&!keepInland&&!d.gazetteer&&shore&&(coastalNames.has(name)||(!label.feature&&shore.distance<5)||label.feature==='anchor');
      if(coastal){
        // Editorial coastal sides keep west-coast names in north-to-south order.
        // Candidates never jump to another side of a headland to fill a vacancy.
        const west=['Kapalua','Nāpili','Kahana','Honokōwai','Kāʻanapali','Lāhainā','Launiupoko','Olowalu','Kīhei','Wailea','Keawakapu','Mākena','Kanahena','Keoneʻōʻio'];
        const north=['Honokōhau','Kahakuloa','Waiheʻe','Waiʻehu','Paukūkalo','Kahului','Pāʻia','Lower Pāʻia','Kūʻau','Pauwela','Huelo','Keʻanae','Nāhiku'];
        const south=['Kīpahulu','Kaupō'];
        const side=name==='Māʻalaea Harbor'?'west':west.includes(name)?'west':north.includes(name)?'north':south.includes(name)?'south':'east';
        // Keep close land-side candidates; water is a preference, not a reason to detach a name.
        positions=positions.filter(([lx,ly])=>{if(['Hāmoa','Paukūkalo','Kūʻau'].includes(name))return true;const r=labelRect(lx,ly),samples=[0,.5,1].flatMap(q=>[r.y,r.y+r.h].map(yy=>onLand(r.x+r.w*q,yy)));return samples.every(Boolean)||samples.every(v=>!v);});
        const editorialDy=data.id==='maui'?({'Kapalua':-12,'Nāpili':-4,'Kahana':5,'Honokōwai':10,'Kāʻanapali':15}[name]||0):0;
        const curated={'Pāʻia':[-28,-16],'Kūʻau':[35,-18],'Waiheʻe':[-8,-64],'Waiʻehu':[27,-53],'Kahului':[6,-26]};
        if(data.id==='maui'&&curated[name]){const [dx,dy]=curated[name];for(const shift of [0,-8,8]){const lx=x+dx,ly=y+dy+shift;if([-.5,0,.5].every(q=>[ly-size,ly+labelHeight-size].every(yy=>!onLand(lx+width*q,yy))))positions.push([lx,ly]);}}
        for(const gap of [4,8,12,18,24,36])for(const slide of [0,-4,4,-8,8,-14,14,-20,20]){
          const lx=side==='west'?x-width/2-gap:side==='east'?x+width/2+gap:x+slide,
            ly=side==='north'?y-gap:side==='south'?y+size+gap:y+size*.32+slide+editorialDy;
          if([-.5,-.25,0,.25,.5].every(q=>[ly-size,ly,ly+labelHeight-size].every(yy=>!onLand(lx+width*q,yy))))positions.push([lx,ly]);
        }
      }
      // Dense coastal settlements need close alternatives along the full text edge.
      if(name==='Kūʻau')for(const gap of [3.5,5,7,9])for(const fraction of [0,.25,.5,.75,1])positions.push(
        [x-inkBox.x-inkBox.w*fraction,y-gap-inkBox.y-inkBox.h],
        [x-inkBox.x-inkBox.w*fraction,y+gap-inkBox.y]);
      const labelGap=([lx,ly])=>{const r=labelRect(lx,ly);return Math.hypot(Math.max(r.x-x,0,x-r.x-r.w),Math.max(r.y-y,0,y-r.y-r.h));};
      positions.sort((a,b)=>{const gap=labelGap(a)-labelGap(b);
        // Keep this town west of its visitor-center label when distances tie.
        // Browser and server floating-point rounding must not swap its coast side.
        return data.id==='maui'&&d.memoryLayout&&name==='Kīpahulu'&&Math.abs(gap)<1e-8?a[0]-b[0]:gap;
      });
      // The summit anchors the leading edge of its name, below the numbered marker.
      if(d.mauiPersonalLabels&&name==='Haleakalā Summit')positions=[24,28,32].map(gap=>[x-inkBox.x,y+gap-inkBox.y]);
      if(label.makenaBeach)positions=[... [17,18,19].map(dy=>[x-4-inkBox.x-inkBox.w,y+dy]),...[3.5,5,7].map(gap=>[x+gap-inkBox.x,centredBaseline])];
      for(const [lx,ly] of positions) {
        const rect=labelRect(lx,ly);
        if((label.memoryPlace||data.region==='hawaii')&&labelGap([lx,ly])>8)continue;
        if(data.region==='hawaii'&&landRings.length){
          // Keep the entire lettering box on one side of the shore, never across it.
          const margin=1.2,landSide=onLand(rect.x-margin,rect.y-margin);
          let crosses=false;
          for(let sx=rect.x-margin;sx<=rect.x+rect.w+margin&&!crosses;sx+=2.5)
            for(let sy=rect.y-margin;sy<=rect.y+rect.h+margin;sy+=2.5)
              if(onLand(sx,sy)!==landSide){crosses=true;break;}
          if(crosses)continue;
        }
        if(label.airport&&rect.x<x+4&&rect.x+rect.w>x-4&&rect.y<y+4&&rect.y+rect.h>y-4)continue;
        if(keepInland&&![0,.5,1].every(q=>[rect.y,rect.y+rect.h].every(yy=>onLand(rect.x+rect.w*q,yy))))continue;
        if(!coastal&&!label.feature&&Math.hypot(lx-x,ly-y)>(d.mauiPersonalLabels&&name==='Haleakalā Summit'?85:keepInland?55:label.priority===0?60:45))continue;
        if(labels.some(other=>other!==label&&!other.feature&&other.type==='district'&&!(d.townDetail==='essential'&&other.essential===false)&&(()=>{const [ox,oy]=project(other.pos);return ox>rect.x-3&&ox<rect.x+rect.w+3&&oy>rect.y-3&&oy<rect.y+rect.h+3;})()))continue;
        if(label.feature==='text'&&labelGap([lx,ly])>12)continue;
        if(!place(rect))continue;
        labelReservations.push(rect);
        if(label.feature&&label.feature!=='text'){
          occupied.push({x:x-7,y:y-8,w:14,h:17});
          const symbol=label.feature==='anchor'?'<circle cx="0" cy="-5" r="2"/><path d="M0-3V6M-4-1H4M-6 2Q-5 7 0 7Q5 7 6 2M-6 2l-1 3M6 2l1 3"/>':label.feature==='peak'?'<path d="M-6 5L0-6 6 5ZM-2-2l2 2 2-2"/>':'<path d="M0-7L-5 0H-3L-7 5H7L3 0H5ZM0 5V9"/>';
          art+=`<g aria-label="${escape(label.name+' '+(label.sublabel||''))}" transform="translate(${x},${y})" stroke="${t.ink}" stroke-width="1" fill="${t.paper}">${symbol}</g>`;
        }
        const waterLabel=landRings.length&&!onLand(lx,ly-size*.5), labelInk=waterLabel&&['pacific','night','blueprint','arcade'].includes(d.theme)?t.paper:ink;
        if(label.airport)art+=`<g aria-label="Kahului Airport" transform="translate(${x},${y}) scale(.65)" fill="${t.ink}" stroke="${t.paper}" stroke-width=".4"><path d="M0-5 .8-2 .8-.5 5 2 5 3 .7 1.6 .7 4 2 5V5.7L0 5-2 5.7V5L-.7 4V1.6L-5 3V2L-.8-.5V-2Z"/></g>`;
        if(label.memoryPlace&&labelGap([lx,ly])>8){const ex=Math.max(rect.x,Math.min(x,rect.x+rect.w)),ey=Math.max(rect.y,Math.min(y,rect.y+rect.h));art+=`<path d="M${x},${y}L${ex},${ey}" fill="none" stroke="${t.ink}" stroke-width=".45" stroke-opacity=".65"/>`;}
        if(!label.feature&&!label.airport&&name!=='Molokini')art+=`<circle ${label.memoryPlace?'data-memory-location':'data-settlement'}="${escape(name)}" cx="${x}" cy="${y}" r="1.5" fill="${t.ink}" stroke="${t.paper}" stroke-width=".5"/>`;
        art+=`<g data-place-ink="true" ${label.cartographic?`data-cartographic-feature="${escape(name)}"`:""} opacity=".86"><text data-label-placement="${waterLabel?'offshore':'inland'}" x="${lx}" y="${ly}" text-anchor="middle" fill="${labelInk}" stroke="${waterLabel?t.water:t.land}" font-family="EB Garamond,Georgia,serif" opacity="${lettering?0:1}" font-size="${size}" font-weight="${hierarchy>=1.1?600:400}" font-style="${label.feature||label.natural?'italic':'normal'}" letter-spacing="${.25*d.labelScale}" stroke-width="${1.5*d.labelScale}">${escape(name)}</text>`;
        if(lettering)art+=lettering.paths(name,lx,ly,size,fontStyle,labelInk,waterLabel?t.water:t.land,.15);
        if(label.sublabel)art+=`<text x="${lx}" y="${ly+9}" text-anchor="middle" fill="${labelInk}" stroke="${waterLabel?t.water:t.land}" stroke-width="2" font-family="EB Garamond,Georgia,serif" font-size="7" font-style="italic">${escape(label.sublabel)}</text>`;
        art+='</g>';
        break;
      }
    }
    if (d.streets && d.roads !== 'none') {
      const seen = new Set(), candidates=[];
      for(const road of data.labelPaths || data.roads || []) {
        if(d.roads==='main' && !['motorway','trunk','primary','secondary'].includes(road.kind))continue;
        if(!road.name || road.name.length>42 || road.kind.endsWith('_link'))continue;
        const points=road.points.map(project);
        const required=road.name.length*5.3+12;
        for(let i=0;i<points.length-1;i++) {
          const a=points[i];
          for(let j=i+1;j<Math.min(points.length,i+60);j++) {
            const b=points[j],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
            if(length<required)continue;
            const deviation=points.slice(i+1,j).some(q=>Math.abs((b[0]-a[0])*(a[1]-q[1])-(a[0]-q[0])*(b[1]-a[1]))/length>5);
            if(!deviation)candidates.push({name:road.name,a,b,length});
            break;
          }
        }
      }
      candidates.sort((a,b)=>b.length-a.length);
      for(const c of candidates) {
        if(seen.has(c.name) || seen.size>=42)continue;
        const x=(c.a[0]+c.b[0])/2,y=(c.a[1]+c.b[1])/2,width=c.name.length*5.3;
        let angle=Math.atan2(c.b[1]-c.a[1],c.b[0]-c.a[0])*180/Math.PI;if(angle>90)angle-=180;if(angle< -90)angle+=180;
        const rad=angle*Math.PI/180,rw=Math.abs(Math.cos(rad))*width+Math.abs(Math.sin(rad))*12,rh=Math.abs(Math.sin(rad))*width+Math.abs(Math.cos(rad))*12;
        if(!place({x:x-rw/2,y:y-rh/2,w:rw,h:rh}))continue;
        seen.add(c.name);art+=`<text transform="translate(${x},${y}) rotate(${angle})" text-anchor="middle" dy="-3" font-size="10" letter-spacing=".4" stroke-width="3">${escape(c.name)}</text>`;
      }
    }
    return art+'</g>';
  }
  // Absolute colors are shared by the measured bands and their printed key.
  function reliefColors(t,kind){
    const mix=(a,b,f)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-f)+parseInt(b.slice(i,i+2),16)*f).toString(16).padStart(2,'0')).join('');
    return kind==='land'?[0,.09,.18,.28,.40].map(f=>mix(t.land,t.ink,f)):[0,.07,.14,.22,.32].map(f=>mix(t.water,t.ink,f));
  }

  // Approved 2026-09-09 Maui / Personal atlas review e89950. Coordinates are
  // print-space offsets, never geographic changes; colors remain theme-driven.
  const mauiAtlasReview = {
  "text:Lānaʻi:0": {
    "bend": 1,
    "dx": -2.066592623871827,
    "dy": 7.914292153331417,
    "glyphs": [
      "matrix(0.9985457159366542 -0.053911531090804134 0.053911531090804134 0.9985457159366542 0.31400677063842863 -0.3459250834042109)",
      "matrix(0.9995284862467724 -0.03070513281579701 0.03070513281579701 0.9995284862467724 0.15916091138483068 -0.7859315982732937)",
      "matrix(0.9999668350886611 -0.008144244763415066 0.008144244763415066 0.9999668350886611 0.029708019629737237 -0.984412256219855)",
      "matrix(0.9999190091485642 0.012726945562608519 -0.012726945562608519 0.9999190091485642 -0.04793764399464351 -0.9546019001217019)",
      "matrix(0.999403422991086 0.03453690944048694 -0.03453690944048694 0.999403422991086 -0.36153838728368726 -0.8046682308846016)",
      "matrix(0.9991005303888111 0.04240436506771899 -0.04240436506771899 0.9991005303888111 -0.23271877060312818 -0.5995666405855218)"
    ],
    "cx": 111.69624460910251,
    "cy": 374.16077493131945,
    "scale": 1.21,
    "rotation": 0,
    "groupAnchor": [
      107.89090909090714,
      379.26184234433066
    ]
  },
  "text:MAUI:0": {
    "dx": -0.08482236993540937,
    "dy": -1
  },
  "text:A PERSONAL ATLAS:0": {
    "dx": 0,
    "dy": -8
  },
  "text:Kahoʻolawe:0": {
    "bend": -3,
    "dx": 2.516616708223978,
    "dy": 1.3388541026344,
    "glyphs": [
      "matrix(0.9956513481926368 0.09315789200161761 -0.09315789200161761 0.9956513481926368 -0.7111725722196311 0.7533708074321339)",
      "matrix(0.9972584417055118 0.07399730026895787 -0.07399730026895787 0.9972584417055118 -0.6682901597548252 1.6251047533210112)",
      "matrix(0.9984074207004879 0.05641473469049585 -0.05641473469049585 0.9984074207004879 -0.8015570287549849 2.1411014749227206)",
      "matrix(0.9991967710191813 0.040072593937029805 -0.040072593937029805 0.9991967710191813 -0.641449094959512 2.552990779333186)",
      "matrix(0.999637515377064 0.026922812831692566 -0.026922812831692566 0.999637515377064 -0.7355956968835073 2.7227964232115482)",
      "matrix(0.9998481526553071 0.017426176625114725 -0.017426176625114725 0.9998481526553071 -0.5078104063834985 2.8899950553435474)",
      "matrix(0.9999888928608861 0.0047131894571819655 -0.0047131894571819655 0.9999888928608861 -0.41667886326212056 2.9673516822889496)",
      "matrix(0.9999632871986787 -0.008568795412022295 0.008568795412022295 0.9999632871986787 -0.281749839332349 2.9617586391092345)",
      "matrix(0.999549517093205 -0.030012711952456583 0.030012711952456583 0.999549517093205 -0.08981622372374432 2.7812145396013648)",
      "matrix(0.9988835276257853 -0.04724085348369162 0.04724085348369162 0.9988835276257853 0.06411910747004868 2.4557429914987097)"
    ],
    "cx": 308.8920440446374,
    "cy": 582.7481437800694,
    "scale": 1.05,
    "rotation": 0,
    "groupAnchor": [
      296.39999999998935,
      588.2233858952527
    ]
  },
  "text:Places & recollections:0": {
    "dx": 0.00046157836912925606,
    "dy": -15.879599928238099,
    "cx": 149.98628234863276,
    "cy": 98.44955825000432,
    "scale": 1.2,
    "rotation": 0
  },
  "text:Molokaʻi:0": {
    "dx": -2.888967112998131,
    "dy": -3.289617773559854,
    "cx": 150.2536503794127,
    "cy": 228.24703596309297,
    "scale": 1.2125116817366444,
    "rotation": 0,
    "groupAnchor": [
      146.29090909088762,
      238.0
    ]
  },
  "text:Pacific Ocean:0": {
    "dx": -23.373808641356845,
    "dy": 13.819711840100808,
    "cx": 687.0608374564542,
    "cy": 245.9696665846476,
    "scale": 1,
    "rotation": 0
  },
  "text:Kīpahulu visitor center:0": {
    "dx": 13.9224488529278,
    "dy": 10.797085987759488
  },
  "text:LAND & OCEAN · 2026 EDITION:0": {
    "dx": 0,
    "dy": -2
  },
  "icon:plumeria:0": {
    "dx": 0.0,
    "dy": -17.2375422261901,
    "cx": 149.99999999999994,
    "cy": 125.00000762939447,
    "scale": 1.5,
    "rotation": 0
  },
  "icon:plumeria:1": {
    "dx": -0.6205790659216746,
    "dy": -16.82174435442988,
    "cx": 750.0,
    "cy": 125.00000762939447,
    "scale": 1.5,
    "rotation": 0
  },
  "text:20°45′N:1": {
    "dx": -0.13975400974163676,
    "dy": 0
  },
  "icon:Elevation and ocean depth color key:0": {
    "dx": 212.95495603159713,
    "dy": -71.38104306640707,
    "scale": 0.6770536027698423,
    "cx": 529.5,
    "cy": 703.9639587402344
  },
  "text:PLACES TO REMEMBER:0": {
    "dx": 0,
    "dy": -6
  },
  "icon:Scale of Miles:0": {
    "dx": -0.011382231671632326,
    "dy": 17.590529795494376,
    "cx": 726.9817810051109,
    "cy": 708.9423528949353,
    "scale": 1,
    "rotation": 0
  },
  "icon:Engraved north compass:0": {
    "dx": 0.6105824972360097,
    "dy": 11.927245446536062,
    "cx": 811.0000000928671,
    "cy": 703.5454069651084,
    "scale": 1,
    "rotation": 0
  },
  "text:FOR THE ISLAND OF:0": {
    "dx": 0,
    "dy": -8
  },
  "text:Paʻiloa Beach:0": {
    "dx": 0,
    "dy": 0.24546030039641664
  },
  "text:Pauwela:0": {
    "dx": 10.99998234671773,
    "dy": -6.998780344963336,
    "scale": 0.6119581663066128,
    "cx": 507.84706115722656,
    "cy": 290.5028228759765,
    "anchor": [
      507.8470731415974,
      294.0532763617327
    ]
  },
  "text:Kūʻau:0": {
    "dx": 1.9999949053128034,
    "dy": 0.0010495055614683224,
    "scale": 0.6661145802211825,
    "cx": 459.40725708007807,
    "cy": 295.02629089355463,
    "anchor": [
      459.4072645385179,
      298.5767465406023
    ]
  },
  "icon:Māʻalaea Harbor :0": {
    "dx": 0.4434215389403562,
    "dy": 2.8900878038796236,
    "scale": 0.3284318557772681,
    "cx": 371.98757934570307,
    "cy": 404.4160156249999
  },
  "text:Māʻalaea Harbor:0": {
    "dx": 7.118224596923085,
    "dy": 0.1436493625870412,
    "scale": 0.6434560338808825,
    "cx": 371.86343383789057,
    "cy": 393.71232604980463,
    "anchor": [
      372.03957243226864,
      397.2627937115408
    ]
  },
  "text:Launiupoko:0": {
    "dx": -0.31419908210023095,
    "dy": -4.89688350494464
  },
  "text:OGG:0": {
    "dx": 6.096075843494191,
    "dy": 17.05532731999938
  },
  "text:ʻAlenuihāhā Channel:0": {
    "dx": 13.585534795448211,
    "dy": 14.10288196890474,
    "cx": 673.5201913799299,
    "cy": 578.3433109601696,
    "scale": 1,
    "rotation": 0
  },
  "text:ʻAuʻau Channel:0": {
    "dx": 4.7401720979965205,
    "dy": -77.30494117003144,
    "cx": 185.98207972902614,
    "cy": 407.76354013571927,
    "scale": 0.7925949639289512,
    "rotation": 79.02585878013588,
    "groupAnchor": [
      188.84363636363713,
      409.1371443105534
    ]
  },
  "text:Pailolo Channel:0": {
    "dx": -9.801585588868505,
    "dy": -3.43936692753374,
    "cx": 214.007520664806,
    "cy": 235.47631289391654,
    "scale": 1.0232060200537445,
    "rotation": 20.784756963822247,
    "groupAnchor": [
      216.1090909090662,
      237.24548476569632
    ]
  },
  "text:Oneloa Beach:0": {
    "dx": -3.3725552442972457,
    "dy": -0.6304024237348358,
    "cx": 385.5458374023437,
    "cy": 539.3544006347656,
    "scale": 0.9761516601208013,
    "rotation": 0,
    "anchor": [
      385.54582509089437,
      538.4048363518926
    ]
  },
  "text:Māʻalaea Bay:0": {
    "dx": -12.734836697905052,
    "dy": -7.649156611103194,
    "cx": 379.72707506974814,
    "cy": 445.1083640100733,
    "scale": 1,
    "rotation": 0
  },
  "text:Olowalu:0": {
    "dx": 0.0,
    "dy": 0.17439558439457414,
    "cx": 273.2392196655273,
    "cy": 394.85981750488276,
    "scale": 1,
    "rotation": 0
  },
  "text:June 12–21, 2026:0": {
    "dx": 0.0,
    "dy": -16.116064103463543,
    "cx": 749.6425743103027,
    "cy": 98.44955825805658,
    "scale": 1.25,
    "rotation": 0
  },
  "text:where it all began. They made us pose just like our wedding picture.:0": {
    "dx": -0.10353855192511219,
    "dy": -0.10344844004339393,
    "cx": 645.9682006835938,
    "cy": 814.6251525878906,
    "scale": 1,
    "rotation": 0
  },
  "text:MAUI · THE VALLEY ISLE · HAWAIIAN ARCHIPELAGO:0": {
    "dx": 0.0,
    "dy": -0.22347746629634457,
    "cx": 206.13284301757812,
    "cy": 705.1652154922485,
    "scale": 1,
    "rotation": 0
  },
  "text:Keʻanae:0": {
    "dx": 3.0,
    "dy": -3.0,
    "cx": 641.4720153808594,
    "cy": 344.1908721923828,
    "scale": 1,
    "rotation": 0
  },
  "text:Nāhiku:0": {
    "dx": 2.0,
    "dy": -3.0,
    "cx": 665.7665405273438,
    "cy": 372.2543182373047,
    "scale": 1,
    "rotation": 0
  }
};
  // Template rules are shared by Hawaiʻi personal atlases; geographic labels
  // remain scoped to the island where they were approved.
  // Approved Maui standalone review f7df88; all palettes, geographic data unchanged.
  const hawaiiAtlasTemplateKeys=new Set(['text:MAUI:0','text:A PERSONAL ATLAS:0','text:FOR THE ISLAND OF:0','text:LAND & OCEAN · 2026 EDITION:0','text:Places & recollections:0','text:June 12–21, 2026:0','icon:plumeria:0','icon:plumeria:1','icon:Engraved north compass:0','icon:Scale of Miles:0','icon:Elevation and ocean depth color key:0','text:PLACES TO REMEMBER:0','text:MAUI · THE VALLEY ISLE · HAWAIIAN ARCHIPELAGO:0']);
  const hawaiiHeaderKeys=new Set([...hawaiiAtlasTemplateKeys].slice(0,8));
  const latestMauiReviews={"atlas": {"text:Kalohi Channel:0": {"dx": -16.002756264512442, "dy": 24.308603409810758, "scale": 0.7603925304961132, "rotation": 9.235995367228725, "bend": 0, "cx": 131.93005073818173, "cy": 241.9755233863803}, "text:ʻAuʻau Channel:0": {"dx": 0, "dy": 0.09933889370256566, "scale": 1, "rotation": 0, "bend": 0, "cx": 190.72226886776485, "cy": 330.4586068325593}, "text:Pailolo Channel:0": {"dx": 4.9892639209164145, "dy": -1.9835153628102944, "scale": 1, "rotation": 0, "bend": 0, "cx": 204.20593752789978, "cy": 232.03694341198548}, "text:ʻAlalākeiki Channel:0": {"dx": 36.22156835144477, "dy": 13.441217276265661, "scale": 0.6490515573950258, "rotation": -74.68981049052246, "bend": 0, "cx": 347.94859867986327, "cy": 553.5548065551887, "groupAnchor": [345.70909090909464, 554.4946890378245]}}};
  const submittedAtlasLayout={"text:ʻAlalākeiki Channel:0": {"dx": 8.937633810189027, "dy": 14.824805676278402, "scale": 1.3251992408381634, "rotation": 25.325098210403894, "bend": 0, "cx": 384.170175127899, "cy": 566.9960528678412}, "icon:7:0": {"dx": 15.176897389824717, "dy": -39.25563293012965, "scale": 1, "rotation": 0, "bend": 0, "cx": 417.5400238037109, "cy": 561.4000244140624}, "text:Oneloa Beach:0": {"dx": -0.029393091936640303, "dy": -4.7760725320983966, "scale": 1, "rotation": 0, "bend": 0, "cx": 382.17329371503723, "cy": 538.4430795351362}, "text:Pacific Ocean:0": {"dx": 0.13330559952987642, "dy": 6.387661613329726, "scale": 1, "rotation": 0, "bend": 0, "cx": 663.6870174407959, "cy": 259.7893733978271}, "text:Keālia Pond:0": {"dx": 20.09633055415304, "dy": -1.8550751929404896, "scale": 1.0260020303866515, "rotation": 0, "bend": 0, "cx": 401.7034606933593, "cy": 407.24505615234364}, "text:Māʻalaea Harbor:0": {"dx": -11.494772601287593, "dy": 0.20697148858857872, "scale": 1.4383482400877359, "rotation": 0, "bend": 0, "cx": 378.98162045149553, "cy": 394.0590540702796}};
  function applyMauiAtlasReview(svg, d, h, latest=false, editionEdits=null, templateOnly=false) {
    if(!Object.hasOwn(islandFooters,d.city)||d.layout!=='atlas'||d.climate||d.gazetteer)return svg;
    const personal=d.legend&&d.memoryLayout;
    const counts=new Map(), replacements=[];
    const decode=s=>s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'");
    const attr=(tag,name)=>tag.match(new RegExp('\\b'+name+'="([^"]*)"'))?.[1];
    const tokens=/<g\b[^>]*>|<text\b[^>]*>[\s\S]*?<\/text>|<image\b[^>]*\/>/g;
    let match;
    while((match=tokens.exec(svg))){
      const tag=match[0],start=match.index;let end=tokens.lastIndex,name,type='text';
      if(tag.startsWith('<g')){
        if(attr(tag,'data-shared-cartography')){
          const groups=/<g\b[^>]*>|<\/g>/g;groups.lastIndex=end;let depth=1,g;
          while(depth&&(g=groups.exec(svg)))depth+=g[0]==='</g>'?-1:1;
          tokens.lastIndex=groups.lastIndex;continue;
        }
        const aria=attr(tag,'aria-label');
        if(latest&&attr(tag,'data-applied-review')){const parts=decode(attr(tag,'data-applied-review')).split(':');type=parts.shift();parts.pop();name=parts.join(':');}
        else if(tag.includes('data-place-ink'))name=decode(svg.slice(end).match(/^<text\b[^>]*>(.*?)<\/text>/)?.[1]||'');
        else if(tag.includes('data-memory-heading'))name=aria;
        else if(tag.includes('data-marine-label'))name=attr(tag,'data-marine-label');
        else if(tag.includes('data-review-label'))name=attr(tag,'data-review-label');
        else if(['Molokaʻi','Lānaʻi','Kahoʻolawe'].includes(aria))name=aria;
        else if(latest&&/ depth$/.test(aria||'')){name=aria;type='icon';}
        else if(['Elevation and ocean depth color key','Scale of Miles','Engraved north compass','Māʻalaea Harbor '].includes(aria)){name=aria;type='icon';}
        else continue;
        const groups=/<g\b[^>]*>|<\/g>/g;groups.lastIndex=end;let depth=1,g;
        while(depth&&(g=groups.exec(svg)))depth+=g[0]==='</g>'?-1:1;
        if(depth)continue;end=groups.lastIndex;
      }else if(tag.startsWith('<image')){if(!tag.includes('data-header-ornament'))continue;name=attr(tag,'data-header-ornament');type='icon';}
      else {if(attr(tag,'opacity')==='0')continue;name=decode(tag.replace(/^<text[^>]*>|<\/text>$/g,''));}
      if(!editionEdits&&!d.legend){if(name==='AN ISLAND ATLAS')name='A PERSONAL ATLAS';if(name==='Land & Ocean'&&Number(attr(tag,'x'))===150)name='Places & recollections';if(name==='Aloha ʻĀina'&&Number(attr(tag,'x'))===750)name='June 12–21, 2026';}
      if(!editionEdits&&d.legend&&d.memoryLayout&&name==='LAND & OCEAN')name='LAND & OCEAN · 2026 EDITION';
      if(!editionEdits&&d.legend&&name===curated.headerLeft&&Number(attr(tag,'x'))===150)name='Places & recollections';
      if(!editionEdits&&type==='text'&&name===d.title&&Number(attr(tag,'y'))===122)name='MAUI';
      if(!editionEdits&&type==='text'&&name===d.subtitle)name='MAUI · THE VALLEY ISLE · HAWAIIAN ARCHIPELAGO';
      if(!editionEdits&&type==='text'&&(name===d.visitDates||(d.legend&&name===curated.name))&&Number(attr(tag,'x'))===750)name='June 12–21, 2026';
      const seed=type+':'+name,index=counts.get(seed)||0;counts.set(seed,index+1);
      const id=seed+':'+index,standaloneEdit=null,e=editionEdits?editionEdits[id]:latest?(d.city==='maui'?latestMauiReviews.atlas[id]:null):(standaloneEdit||mauiAtlasReview[id]);
      tokens.lastIndex=end;
      // October 16 direction supersedes accumulated channel rotations and the clipped Molokaʻi offset, only on personal atlases.
      if(d.mauiPersonalLabels&&(name.includes('Channel')||name==='Molokaʻi'))continue;
      if(templateOnly&&!hawaiiAtlasTemplateKeys.has(id)&&!id.startsWith('text:20°')&&!id.startsWith('text:where it all began.'))continue;
      if(!e||(!editionEdits&&!latest&&((!personal&&!standaloneEdit&&!hawaiiHeaderKeys.has(id))||(d.city!=='maui'&&!hawaiiAtlasTemplateKeys.has(id)))))continue;
      let art=svg.slice(start,end),cx=e.cx||0,cy=e.cy||0;
      if(e.anchor){const text=art.match(/<text\b[^>]*>/)?.[0]||'';cx+=Number(attr(text,'x'))-e.anchor[0];cy+=Number(attr(text,'y'))-e.anchor[1];}
      else if(e.groupAnchor){const at=attr(tag,'transform')?.match(/translate\(([^,]+),([^)]*)\)/);if(at){cx+=Number(at[1])-e.groupAnchor[0];cy+=Number(at[2])-e.groupAnchor[1];}}
      else if(!editionEdits&&latest&&!personal)cy+=(h-1125)*((cy-180)/790);
      else if(standaloneEdit)cy+=(h-1125)*((cy-180)/790);
      else if(name==='Elevation and ocean depth color key')cy+=h-1125;
      else if(name==='Māʻalaea Harbor '){const at=attr(tag,'transform')?.match(/translate\(([^,]+),([^)]*)\)/);if(at){cx=Number(at[1]);cy=Number(at[2]);}}
      if(name==='Places & recollections')art=art.replace('Places &amp; recollections','Places &amp; Recollections');
      // This saved Hawaiʻi bend moves its single text node upward by nine units.
      // Match the exported review; it is not a general per-letter bend operation.
      if(latest&&e.bend)art='<g transform="translate(0 '+(-e.bend)+')">'+art+'</g>';
      if(e.glyphs){let i=0;art=art.replace(/<path\b[^>]*\/>/g,path=>e.glyphs[i]?'<g transform="'+e.glyphs[i++]+'">'+path+'</g>':path);}
      replacements.push({start,end,art:'<g data-applied-review="'+escape(id)+'" transform="translate('+e.dx+' '+e.dy+') translate('+cx+' '+cy+') rotate('+(e.rotation||0)+') scale('+(e.scale||1)+') translate('+(-cx)+' '+(-cy)+')">'+art+'</g>'});
    }
    for(const r of replacements.reverse())svg=svg.slice(0,r.start)+r.art+svg.slice(r.end);
    return svg;
  }

  function cartographicLabels(data,d,p,t) {
    const {box,project}=p;let svg='';const referenceBadges=[],labelReservations=[];
    const text = (x, y, value, size, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${escape(value)}</text>`;
    if(data.hachures && d.districts){
      for(const feature of [{name:'Haleakalā',pos:[-156.25,20.708055],peak:true}]){
        const [x,y]=project(feature.pos);
        if(x<box.x+70||x>box.x+box.w-70||y<box.y+30||y>box.y+box.h-30||d.markers.some(m=>{const q=project(m.pos);return Math.hypot(q[0]-x,q[1]-y)<55;}))continue;
        if(feature.peak)svg+=`<path d="M${x},${y-5}l-4,7h8Z" fill="${t.ink}"/>`;
        svg+=text(x,y+(feature.peak?-23:0),feature.name,feature.peak?19:15,`text-anchor="middle" font-family="Baskerville,Georgia,serif" font-style="italic" fill="${t.ink}" stroke="${t.land}" stroke-width="2" paint-order="stroke" letter-spacing="1.5"`);
        if(feature.peak)svg+=text(x,y-10,d.features?'National Park · 3,055 m':'3,055 m',9,`text-anchor="middle" font-family="Baskerville,Georgia,serif" fill="${t.ink}" stroke="${t.land}" stroke-width="2" paint-order="stroke"`);
      }
    }
    if(data.id==='maui'&&d.districts){
      for(const [name,pos,angle] of [['Molokaʻi',d.memoryLayout?[-156.835,21.055]:[-156.845,21.115],-12],['Lānaʻi',[-156.89,20.825],0],['Kahoʻolawe',[-156.62,20.545],-10]]){
        if(d.atlasPreset)continue;
        const q=project(pos);if(name==='Molokaʻi'&&d.memoryLayout)q[1]=box.y+58;const x=Math.max(box.x+24,Math.min(box.x+box.w-45,q[0])),y=Math.max(box.y+25,Math.min(box.y+box.h-25,q[1]));
        if(q[0]<box.x-90||q[0]>box.x+box.w+60||q[1]<box.y-65||q[1]>box.y+box.h+50)continue;
        const size=name==='Kahoʻolawe'?15:18,width=lettering.measure(name,size,'italic',.9);let cursor=-width/2;
        svg+=`<g transform="translate(${x},${y}) rotate(${angle})" aria-label="${name}"><text opacity="0">${name}</text>`;
        for(const letter of name){const advance=lettering.measure(letter,size,'italic',0),dx=cursor+advance/2,dy=name==='Lānaʻi'?0:dx*dx*(name==='Molokaʻi'?-.008:.002);svg+=`<g transform="translate(${dx},${dy}) rotate(${(name==='Lānaʻi'?0:Math.atan(dx*(name==='Molokaʻi'?-.016:.004))*180/Math.PI)})">`+lettering.paths(letter,0,0,size,'italic',t.ink,name==='Molokaʻi'&&d.memoryLayout?t.water:t.land,0)+'</g>';cursor+=advance+.9;}svg+='</g>';
        if(d.mauiPersonalLabels&&name==='Molokaʻi')labelReservations.push({x:x-width/2-5,y:y-38,w:width+10,h:52});

      }
    }
    if(data.id==='maui'&&!d.legend&&d.districts){
      const [x,y]=project([-155.96,20.325]);
      if(x>box.x+40&&x<box.x+box.w-40&&y>box.y+20&&y<box.y+box.h-15)
        svg+=`<g data-review-label="Hawaiʻi">`+text(x,y,'Hawaiʻi',17,`text-anchor="middle" font-family="Baskerville,Georgia,serif" font-style="italic" fill="${t.ink}" letter-spacing="1.2"`)+ '</g>';
    }
    if(d.districts&&data.id==='molokai'){
      const neighbors=d.memoryLayout?[['Lānaʻi',[-156.973,20.947],-.004],['Maui',[-156.695,20.957],.003]]:[['Lānaʻi',[-156.932,20.855],0],['Maui',[-156.73,20.91],0]];
      for(const [name,pos,curve] of neighbors){
        const [x,y]=project(pos),size=18,width=lettering.measure(name,size,'italic',1);let cursor=-width/2;
        if(x<box.x+35||x>box.x+box.w-35||y<box.y+18||y>box.y+box.h-18)continue;
        svg+='<g data-context-island="'+name+'" transform="translate('+x+','+y+')">';
        for(const letter of name){const advance=lettering.measure(letter,size,'italic',0),dx=cursor+advance/2;svg+='<g transform="translate('+dx+','+(dx*dx*curve)+') rotate('+(Math.atan(2*dx*curve)*180/Math.PI)+')">'+lettering.paths(letter,0,0,size,'italic',t.ink,d.memoryLayout||name==='Maui'?t.water:t.land,0)+'</g>';cursor+=advance+1;}
        svg+='</g>';labelReservations.push({x:x-width/2-4,y:y-22,w:width+8,h:32});
      }
    }
    // The ready-made atlas uses its numbered index as the place-name key.
    // Keep the cartography quiet so all ten destinations remain identifiable.
    const labelArt=d.atlasPreset?'':mapLabels(data,d,p,t,[],labelReservations);
    if(d.gazetteer && data.gazetteer){
      const blocked=[...d.markers,{pos:[-156.25,20.708055]}].map(m=>{const [x,y]=project(m.pos);return{x,y,r:31};});
      blocked.push(...labelReservations.map(r=>({x:r.x+r.w/2,y:r.y+r.h/2,rx:r.w/2+8,ry:r.h/2+8})));
      for(const item of data.gazetteer){
        const [ax,ay]=project(item.pos);
        if(ax<box.x+6||ax>box.x+box.w-6||ay<box.y+6||ay>box.y+box.h-6)continue;
        const candidates=[[ax,ay],...[18,32,48,64,80].flatMap(r=>[0,Math.PI/2,Math.PI,Math.PI*1.5,Math.PI/4,Math.PI*.75,Math.PI*1.25,Math.PI*1.75].map(a=>[ax+Math.cos(a)*r,ay+Math.sin(a)*r]))];
        const pos=candidates.find(([x,y])=>x>box.x+18&&x<box.x+box.w-18&&y>box.y+15&&y<box.y+box.h-15&&!blocked.some(b=>Math.abs(b.x-x)<(b.rx??b.r)+15&&Math.abs(b.y-y)<(b.ry??b.r)+10));
        if(!pos)continue;
        const [x,y]=pos;referenceBadges.push({...item,x,y});blocked.push({x,y,r:12});
        svg+=`<g aria-label="${escape(item.code+' '+item.name)}">`;
        if(x!==ax||y!==ay)svg+=`<path d="M${ax},${ay}L${x},${y}" stroke="${t.accent}" stroke-width=".6"/><circle cx="${ax}" cy="${ay}" r="1.5" fill="${t.accent}"/>`;
        svg+=`<rect x="${x-13}" y="${y-9}" width="26" height="18" rx="1" fill="${t.paper}" fill-opacity=".94" stroke="${t.accent}" stroke-width=".6"/>`+text(x,y+3.5,item.code,10.5,`text-anchor="middle" font-family="Baskerville,Georgia,serif" fill="${t.accent}"`)+ '</g>';
      }
    }
    svg += data.labelOpacity?`<g opacity="${data.labelOpacity}">${labelArt}</g>`:labelArt;
    svg += marineLabels(data,d,p,t,labelReservations);
    if(d.districts&&!d.atlasPreset&&data.waterCallouts)for(const item of data.waterCallouts){
      const [ax,ay]=project(item.pos),[lx,ly]=project(item.labelPos),x=lx+(item.labelOffset?.[0]||0),y=ly+(item.labelOffset?.[1]||0),size=item.lines.length>1?10.5:13;
      const width=Math.max(...item.lines.map(line=>lettering.measure(line,size,'italic',.4)));
      labelReservations.push({x:x-width/2-3,y:y-12,w:width+6,h:item.lines.length*12});
      svg+=`<g data-marine-label="${escape(item.name)}">`;
      if(!item.noLeader)svg+=penLeader([x,y+8],[ax,ay],waterInk(t),53,1,.48)+`<circle cx="${ax}" cy="${ay}" r="1.1" fill="${waterInk(t)}"/>`;
      svg+=item.lines.map((line,j)=>`<text x="${x}" y="${y+j*12}" text-anchor="middle" font-family="Baskerville,Georgia,serif" font-style="italic" font-size="${size}" letter-spacing=".4" fill="${waterInk(t)}" stroke="${t.water}" stroke-width="2.5" paint-order="stroke">${escape(line)}</text>`).join('')+'</g>';
    }

    return {svg,labelReservations,referenceBadges};
  }
  const mauiOctoberReview={"revision":"775a4018dc1a692c2e4994d0f3f36d76a9e1f4e37ada6f7e0934e30346d1284f","edits":{"text:Molokaʻi:0":{"dx":-11.832621663412056,"dy":-52.81256867440561,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location","element":{"name":"Molokaʻi","type":"text","originalBounds":{"x":94.85622143502437,"y":357.9809686120966,"width":105.10353444217535,"height":49.38439478686837}},"cx":147.40798865611202,"cy":382.6731660055308},"text:Kealaikahiki Channel:0":{"dx":20.28721412325686,"dy":-4.073569536841546,"scale":1,"rotation":37.701854499426645,"bend":0,"note":"","scope":"location","element":{"name":"Kealaikahiki Channel","type":"text","originalBounds":{"x":108.31189441450661,"y":642.2464092984844,"width":94.41219644173756,"height":76.82158701804849}},"cx":155.51799263537538,"cy":680.6572028075086},"text:Kahoʻolawe:0":{"dx":0.5905673790748551,"dy":-5.437108945897421,"scale":1,"rotation":-11.625575233293034,"bend":0,"note":"","scope":"location","element":{"name":"Kahoʻolawe","type":"text","originalBounds":{"x":254.0723535515758,"y":722.8777145611886,"width":114.77333482492563,"height":37.798306803651144}},"cx":311.4590209640386,"cy":741.7768679630142},"text:Lānaʻi:0":{"dx":-1.5589484839329089,"dy":5.72962218815087,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location","element":{"name":"Lānaʻi","type":"text","originalBounds":{"x":72.25182616445932,"y":529.7204542833888,"width":74.75135451423557,"height":20.156943384499755}},"cx":109.6275034215771,"cy":539.7989259756387},"text:ʻAlenuihāhā Channel:0":{"dx":0.23312769434824077,"dy":17.870892275511096,"scale":1,"rotation":18.146883565969574,"bend":0,"note":"","scope":"location","element":{"name":"ʻAlenuihāhā Channel","type":"text","originalBounds":{"x":636.8259276003475,"y":729.526700655535,"width":100.55954806698719,"height":40.839015897354784}},"cx":687.1057016338411,"cy":749.9462086042124},"text:Kahului Bay:0":{"dx":21.823666204696963,"dy":17.247852396399367,"scale":1,"rotation":9.172998676659631,"bend":0,"note":"","scope":"location","element":{"name":"Kahului Bay","type":"text","originalBounds":{"x":374.493416082289,"y":434.6442254289813,"width":45.546195814433986,"height":14.574538776046097}},"cx":397.266513989506,"cy":441.93149481700436},"text:Māʻalaea Harbor:0":{"dx":5.267412767651194,"dy":-1.2154171803456393,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location","element":{"name":"Māʻalaea Harbor","type":"text","originalBounds":{"x":331.6941922715384,"y":546.4998960930042,"width":71.5853779758088,"height":10.32509603242022}},"cx":367.4868812594428,"cy":551.6624441092142},"text:Pailolo Channel:0":{"dx":-0.2613166594003644,"dy":-12.494174693753735,"scale":0.90888932218241,"rotation":31.080005093450154,"bend":0,"note":"","scope":"location","element":{"name":"Pailolo Channel","type":"text","originalBounds":{"x":172.03380351133563,"y":362.66104540096757,"width":74.32280808543723,"height":49.78477232702687}},"cx":209.19520755405426,"cy":387.553431564481},"text:ʻAuʻau Channel:0":{"dx":-11.957355166584165,"dy":-5.520394788761735,"scale":0.9248163990175852,"rotation":3.8477098721787115,"bend":0,"note":"","scope":"location","element":{"name":"ʻAuʻau Channel","type":"text","originalBounds":{"x":151.08042418948838,"y":481.0351283722025,"width":79.28372385184713,"height":14.045591365226755}},"cx":190.72228611541195,"cy":488.0579240548159},"text:Waiheʻe:0":{"dx":0,"dy":0.1501373968420694,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location","element":{"name":"Waiheʻe","type":"text","originalBounds":{"x":334.0949707031298,"y":446.64352416992193,"width":37.496795654296875,"height":11.35760498046875}},"cx":352.8433685302782,"cy":452.3223266601563},"text:Pacific Ocean:0":{"dx":-112.36599389084358,"dy":-157.80736086783804,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location","element":{"name":"Pacific Ocean","type":"text","originalBounds":{"x":623.3677253723195,"y":417.6992330551148,"width":80.90520477294922,"height":11.95560073852539}},"cx":663.8203277587941,"cy":423.6770334243775}},"design":{"v":1,"city":"maui","theme":"clay","size":"8x10","layout":"atlas","title":"MAUI","subtitle":"MAUI · THE VALLEY ISLE · HAWAIIAN ARCHIPELAGO","dedication":"Smith Ohana","zoom":1,"offsetX":0,"offsetY":0,"legend":false,"compass":true,"compassStyle":"needle","streets":true,"districts":true,"bathymetry":true,"terrain":true,"relief":true,"coastlines":true,"texture":true,"climate":false,"gazetteer":false,"features":true,"labelScale":0.75,"roads":"none","townDetail":"essential","buildings":false,"markers":[],"route":[],"routes":[],"roadWeight":1,"memoryLayout":false,"atlasLabels":false,"atlasPreset":"","socialFooter":false,"frameColor":"brown","paperType":"fine-art","deliveryFormat":"print","tripStart":"","tripEnd":"","dateMode":"trip","residentYear":"","visitDates":""}};
  function sharedCartography(data,d,p,t) {
    if(d.legend&&d.memoryLayout&&!d.atlasLabels)return {svg:'<g data-clean-personal-map="true"></g>',labelReservations:[],referenceBadges:[]};
    const shared=Object.hasOwn(islandFooters,d.city)&&d.layout==='atlas'&&!d.climate&&!d.gazetteer&&!d.atlasPreset&&(d.legend||!d.markers.length);
    const sourceDesign={...(shared?{...d,legend:true,memoryLayout:true}:d),mauiPersonalLabels:d.city==='maui'&&d.memoryLayout&&!d.atlasPreset};
    const sourceData=editionData(data,sourceDesign);
    const source=shared&&!d.legend?projection(sourceData,sourceDesign):p;
    const layer=cartographicLabels(sourceData,sourceDesign,source,t);
    if(!shared)return layer;
    let art=applyMauiAtlasReview(applyMauiAtlasReview(layer.svg,sourceDesign,source.h),sourceDesign,source.h,true);
    if(d.city==='maui')art=applyMauiAtlasReview(art,sourceDesign,source.h,true,submittedAtlasLayout);
    if(sourceData.reviewLayout)art=applyMauiAtlasReview(art,sourceDesign,source.h,true,sourceData.reviewLayout);
    if(d.city==='maui'){
      const reference=projection(data,mauiOctoberReview.design),ratio=source.scale/reference.scale;
      const edits=Object.fromEntries(Object.entries(mauiOctoberReview.edits).map(([id,e])=>{const [cx,cy]=source.project(reference.unproject([e.cx,e.cy]));return[id,{...e,dx:e.dx*ratio,dy:e.dy*ratio,cx,cy}];}));
      art=applyMauiAtlasReview(art,sourceDesign,source.h,true,edits);
    }
    const ratio=p.scale/source.scale,origin=source===p?[0,0]:p.project(source.unproject([0,0]));
    const point=([x,y])=>[origin[0]+x*ratio,origin[1]+y*ratio];
    return {
      svg:'<g data-shared-cartography="atlas" transform="translate('+origin.join(' ')+') scale('+ratio+')">'+art+'</g>',
      labelReservations:layer.labelReservations.map(r=>{const [x,y]=point([r.x,r.y]);return {...r,x,y,w:r.w*ratio,h:r.h*ratio};}),
      referenceBadges:layer.referenceBadges.map(r=>{const [x,y]=point([r.x,r.y]);return {...r,x,y};})
    };
  }

  function render(data, input) {
    data=editionData(data,input);
    const d = normalize(input), t = themes[d.theme], p = projection(data, d), { w, h, box, project } = p;
    const panelShift=0;
    const num = v => v.toFixed(2);
    const path = points => points.map((pos, i) => (i ? 'L' : 'M') + project(pos).map(num).join(',')).join('');
    const contourPath = points => {
      const raw=points.map(project), pts=[];
      for(const point of raw)if(!pts.length||Math.hypot(point[0]-pts[pts.length-1][0],point[1]-pts[pts.length-1][1])>.8)pts.push(point);
      if(raw.length&&pts[pts.length-1]!==raw[raw.length-1])pts.push(raw[raw.length-1]);
      if(pts.length<3)return path(points);
      let out='M'+pts[0].map(num).join(',');
      for(let i=1;i<pts.length-1;i++)out+='Q'+pts[i].map(num).join(',')+' '+[(pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2].map(num).join(',');
      return out+'L'+pts[pts.length-1].map(num).join(',');
    };
    const text = (x, y, value, size, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${escape(value)}</text>`;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${sizes[d.size].w * 300}" height="${sizes[d.size].h * 300}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escape(d.title)} custom map print"><title>${escape(d.title)} — Pathfindr Prints</title><defs><clipPath id="map-area"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"/></clipPath></defs><rect width="${w}" height="${h}" fill="${t.paper}"/><g font-family="Helvetica, Arial, sans-serif" fill="${t.ink}">`;
    if(data.sideTownLabels)svg+='<defs><filter id="ibiza-letter-ink" x="-5%" y="-10%" width="110%" height="120%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="31" result="grain"/><feColorMatrix in="grain" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .14 0 0 0 .86" result="coverage"/><feComposite in="SourceGraphic" in2="coverage" operator="in"/></filter></defs>';
    const displayFont = d.theme === 'arcade' ? 'Helvetica,Arial,sans-serif' : 'Baskerville,Palatino,Georgia,serif';
    const titleStyle = `font-family="${displayFont}" font-weight="${d.theme === 'arcade' ? 900 : 400}" letter-spacing="${d.theme === 'arcade' ? -1.5 : -.8}"`;
    if (d.layout === 'atlas') {
      if(data.landPolygons){
        svg+=`<g data-review-label="${d.legend?'A PERSONAL ATLAS':'AN ISLAND ATLAS'}">`+[...(d.legend?'A PERSONAL ATLAS':'AN ISLAND ATLAS')].map((letter,i)=>{const dx=(i-((d.legend?'A PERSONAL ATLAS':'AN ISLAND ATLAS').length-1)/2)*9,x=450+dx,y=29+dx*dx*.002;return text(x,y,letter,10,`text-anchor="middle" transform="rotate(${Math.atan(dx*.004)*180/Math.PI},${x},${y})" font-family="Baskerville,Georgia,serif"`);}).join('')+'</g>';
        svg+=text(450,61,'FOR THE ISLAND OF',9,'text-anchor="middle" letter-spacing="2.5" font-family="Baskerville,Georgia,serif"');
        svg+=text(450,122,d.title,Math.min(Object.hasOwn(islandFooters,d.city)?(/[ĀĒĪŌŪ]/.test(d.title)?66:76):data.region==='hawaii'?66:76,(Object.hasOwn(islandFooters,d.city)?520:1250)/Math.max(1,d.title.length)),`text-anchor="middle" font-family="${displayFont}" letter-spacing="7"`);
        svg+=text(450,145,d.legend&&d.memoryLayout?'LAND & OCEAN':'LAND & OCEAN · 2026 EDITION',10,'text-anchor="middle" letter-spacing="1.8" font-family="Baskerville,Georgia,serif"');
        if(d.title.length<8||Object.hasOwn(islandFooters,d.city)){
          svg+=text(150,102,d.legend&&d.memoryLayout?curated.headerLeft:d.legend?'Places & recollections':'Land & Ocean',11,'text-anchor="middle" font-family="Baskerville,Georgia,serif" font-style="italic"')+text(750,102,d.legend?(d.memoryLayout?curated.name:d.visitDates||'A Geography of Memories'):'Aloha ʻĀina',11,'text-anchor="middle" font-family="Baskerville,Georgia,serif" font-style="italic"');
          for(const x of [150,750])svg+=`<image data-header-ornament="plumeria" href="${data.headerOrnament||plumeria}" x="${x-80}" y="109" width="160" height="32" preserveAspectRatio="xMidYMid meet"/>`;
        } else {
          svg+=text(810,62,d.legend?(d.memoryLayout?curated.name:d.visitDates||'A Geography of Memories'):'Aloha ʻĀina',10,'text-anchor="end" font-family="Baskerville,Georgia,serif" font-style="italic"');
        }
      }else{
        svg+=text(48,50,'PATHFINDR / PERSONAL ATLAS',10,'letter-spacing="2"')+text(46,128,d.title,Math.min(69,1380/Math.max(1,d.title.length)),titleStyle);
      }
    }
    svg += `<g clip-path="url(#map-area)"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="${data.landPolygons ? t.water : t.land}"/><g data-map-content="true">`;
    if (data.landPolygons) {
      const reliefArt=kind=>!d.relief?'':(data.reliefBands||[]).filter(b=>b.kind===kind).map(b=>'<g data-relief-band="'+kind+'-'+b.min+'" fill="'+reliefColors(t,kind)[b.index]+'">'+b.polygons.map(rings=>'<path fill-rule="evenodd" d="'+rings.map(r=>path(r)+'Z').join('')+'"/>').join('')+'</g>').join('');
      svg+=reliefArt('ocean');
      if(d.bathymetry&&!(d.city==='maui'&&d.memoryLayout&&!d.atlasPreset)) for(const contour of data.contours || []) {
        svg += `<path data-depth="${contour.depth}" d="${contourPath(contour.points)}" fill="none" stroke="${data.id==='ibiza'?contourInk(t,'ocean'):t.contour||t.ink}" stroke-opacity="${data.id==='ibiza'?(contour.depth%100===0?.45:.27)*(data.contourStrength||1):contour.depth%500===0?.18:.075}" stroke-width="${contour.depth%500===0?.65:.4}"/>`;
      }
      const molokini=data.landPolygons.find(r=>r[0].every(q=>q[0]>-156.51&&q[0]<-156.48&&q[1]>20.62&&q[1]<20.65));
      if(molokini&&d.coastlines){const shape=path(molokini[0])+'Z';svg+=`<g aria-label="Molokini decorative coastal waterlines">`;for(const width of [5,3])svg+=`<path d="${shape}" fill="none" stroke="${t.ink}" stroke-width="${width}" stroke-opacity=".12"/><path d="${shape}" fill="none" stroke="${t.water}" stroke-width="${width-.6}"/>`;svg+='</g>';}
      for(const rings of data.landPolygons) svg += `<path d="${rings.map(r=>path(r)+'Z').join('')}" fill="${t.land}" fill-rule="evenodd" stroke="${t.ink}" stroke-width="${d.coastlines?1.25:0}" stroke-opacity=".9"/>`;
      svg+=reliefArt('land');
      if(d.features)for(const park of data.parkAreas||[])svg+=`<path aria-label="${escape(park.name)} mapped area" d="${path(park.points)}Z" fill="${t.park}" fill-opacity=".34" stroke="${t.ink}" stroke-opacity=".35" stroke-width=".6" stroke-dasharray="2 2"/>`;
      if(d.terrain) {
        const contours=(data.terrain||[]).filter(c=>data.id==='ibiza'||c.height<=250||c.height%250===0);
        // A restrained engraved-contour shadow, not a modeled solar hillshade.
        // Clip to land so the offset never muddies beaches or bathymetry.
        const landShape=data.landPolygons.map(rings=>`<path d="${rings.map(r=>path(r)+'Z').join('')}" clip-rule="evenodd"/>`).join('');
        svg+=`<defs><clipPath id="map-area-relief-land">${landShape}</clipPath><filter id="map-area-relief-soft" x="-3%" y="-3%" width="106%" height="106%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation=".8"/></filter></defs>`;
        if(d.relief&&data.hillshade){
          const b=data.hillshade.bounds,nw=project([b[0],b[3]]),se=project([b[2],b[1]]);
          svg+=`<image data-terrain-relief="hillshade" opacity="${data.hillshadeOpacity??1}" href="${data.hillshade.image}" x="${nw[0]}" y="${nw[1]}" width="${se[0]-nw[0]}" height="${se[1]-nw[1]}" preserveAspectRatio="none" clip-path="url(#map-area-relief-land)"/>`;
        }
        if(d.relief&&!data.hillshade){svg+=`<g data-terrain-relief="contour-shadow" clip-path="url(#map-area-relief-land)"><g transform="translate(.45 .7)" filter="url(#map-area-relief-soft)" fill="none" stroke="#27332d" stroke-width="2.2" stroke-opacity=".09">`;
        for(const contour of contours.filter(c=>c.height>0&&c.height%500===0))svg+=`<path d="${contourPath(contour.points)}"/>`;
        svg+='</g></g>';}
        for(const contour of contours)svg+=`<path data-elevation="${contour.height}" d="${contourPath(contour.points)}" fill="none" stroke="${data.id==='ibiza'?contourInk(t,'land'):t.ink}" stroke-width="${contour.height%500===0?.55:.32}" stroke-opacity="${data.id==='ibiza'?(contour.height%100===0?.38:.21)*(data.contourStrength||1):contour.height%500===0?.30:.13}"/>`;
      }
      if(d.bathymetry&&d.legend&&(!d.memoryLayout||d.atlasLabels)&&!(d.city==='maui'&&d.memoryLayout&&!d.atlasPreset)) {
        const occupied=[], placeAnchors=[...(d.districts?data.labels||[]:[]),...d.markers].map(l=>project(l.pos));
        for(const contour of data.contours || []) {
          if(contour.points.length<30 || occupied.length>=12)continue;
          const [x,y]=project(contour.points[Math.floor(contour.points.length*.55)]);
          if(data.id==='maui'&&contour.depth===100&&x<box.x+160&&y<box.y+110)continue;
          if(placeAnchors.some(p=>Math.hypot(p[0]-x,p[1]-y)<60))continue;
          if(x<box.x+35||x>box.x+box.w-35||y<box.y+30||y>box.y+box.h-30||occupied.some(p=>Math.hypot(p[0]-x,p[1]-y)<100))continue;
          occupied.push([x,y]);const ci=Math.floor(contour.points.length*.55),ca=project(contour.points[Math.max(0,ci-3)]),cb=project(contour.points[Math.min(contour.points.length-1,ci+3)]);let depthAngle=Math.atan2(cb[1]-ca[1],cb[0]-ca[0])*180/Math.PI;if(depthAngle>90)depthAngle-=180;if(depthAngle< -90)depthAngle+=180;depthAngle=Math.max(-40,Math.min(40,depthAngle));const depthLabel=contour.depth.toLocaleString('en-US')+' m';svg+=`<g aria-label="${depthLabel} depth" transform="rotate(${depthAngle},${x},${y})" opacity=".8">`+lettering.paths(depthLabel,x,y,9,'italic',t.contour||t.ink,t.water,.2)+'</g>';
        }
      }
    }
    for (const surface of data.surfaces || []) {
      const color = ['water', 'ocean', 'river', 'coastal-water'].includes(surface.kind) ? t.water : t.park;
      svg += `<path d="${(surface.rings || []).map(r => path(r) + 'Z').join('')}" fill="${color}" fill-rule="evenodd"/>`;
    }
    if (d.buildings) for (const rings of data.buildings || []) svg += `<path d="${rings.map(r => path(r) + 'Z').join('')}" fill="${t.building}" fill-rule="evenodd"/>`;
    const major = new Set(['motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link']);
    for (const large of d.roads==='none'?[]:d.roads==='main'?[true]:[false, true]) {
      const lines = (data.roads || []).filter(r => major.has(r.kind) === large).map(r => path(r.points)).join('');
      svg += `<path d="${lines}" fill="none" stroke="${large ? t.major : t.road}" stroke-width="${(large ? 2 : 1.1) * d.roadWeight}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    const routes = [...d.routes, d.route].filter(r => r.length > 1);
    if (routes.length) svg += `<path d="${routes.map(path).join('')}" fill="none" stroke="${t.land}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="${routes.map(path).join('')}" fill="none" stroke="${t.accent}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    const sharedLabels=sharedCartography(data,d,p,t),{labelReservations,referenceBadges}=sharedLabels;
    svg+=sharedLabels.svg;

    const placedMemories=[];
    const curatedOffsets={
      'Honolua Bay':[[0,-20]],'Hoʻokipa Beach':[[0,-26],[16,-24]],
      'Road to Hāna':[[0,20],[18,18]],'Wailea Beach':[[-24,0],[-27,-12]],
      'Oneloa Beach':[[22,3],[23,17]],'Molokini':[[-12,23],[-25,20]]
    };
    const markerAnchors=d.atlasPreset?d.markers.map(m=>project(m.pos)):[];
    d.markers.forEach((m, i) => { const [ax,ay]=project(m.pos);
      const southCoast=data.id==='maui'&&m.pos[1]<20.65&&m.pos[1]>20.62;
      const closeChoices=m.label==='Molokini'?[[-8,-26],[-19,-28],[-16,-30],[-1,-33]].map(([dx,dy])=>[ax+dx,ay+dy]):southCoast?[[ax+16,ay],[ax+16,ay-12],[ax-16,ay-12],[ax+20,ay+8]]:[];
      const choices=[[ax,ay],...closeChoices,...(d.memoryLayout?[24,32,40,48]:[24,32,40,48,64,80,96,112,132,152]).flatMap(r=>[-Math.PI/2,-Math.PI/4,0,Math.PI/4,Math.PI/2,Math.PI*3/4,Math.PI,-Math.PI*3/4].map(a=>[ax+Math.cos(a)*r,ay+Math.sin(a)*r]))];
      const leaderClear=([x,y])=>{
        const steps=Math.ceil(Math.hypot(x-ax,y-ay));
        for(let step=2;step<steps-11;step++){
          const px=ax+(x-ax)*step/steps,py=ay+(y-ay)*step/steps;
          if(labelReservations.some(r=>px>=r.x-1&&px<=r.x+r.w+1&&py>=r.y-1&&py<=r.y+r.h+1))return false;
        }
        return true;
      };
      // Reserve an outer ring for dense user-edited clusters before close badges
      // block every radial leader. Geographic anchors and leader endpoints stay exact.
      const cluster=markerAnchors.map((point,index)=>({point,index})).filter(({point})=>Math.hypot(point[0]-ax,point[1]-ay)<24);
      const clusterAngle=-Math.PI/2+Math.max(0,cluster.findIndex(p=>p.index===i))*Math.PI*2/Math.max(1,cluster.length);
      const clusterChoices=cluster.length>=4?[48,64,80].map(radius=>[ax+Math.cos(clusterAngle)*radius,ay+Math.sin(clusterAngle)*radius]):[];
      const curatedChoices=d.atlasPreset?[...clusterChoices,...(curatedOffsets[m.sourceName]||curatedOffsets[m.label]||[]).map(([dx,dy])=>[ax+dx,ay+dy]),[ax,ay],...[18,26,36,48,60,76,94,112,132,152].flatMap(r=>Array.from({length:16},(_,k)=>{const a=-Math.PI/2+k*Math.PI/8;return[ax+Math.cos(a)*r,ay+Math.sin(a)*r];}))]:choices;
      const curatedClear=([x,y])=>{
        const radius=12.5,steps=Math.ceil(Math.hypot(x-ax,y-ay));
        if(x-radius<box.x+8||x+radius>box.x+box.w-8||y-radius<box.y+8||y+radius>box.y+box.h-8)return false;
        if(placedMemories.some(p=>Math.hypot(p[0]-x,p[1]-y)<radius*2+4))return false;
        if(markerAnchors.some(([px,py],j)=>j!==i&&Math.hypot(px-x,py-y)<radius+5))return false;
        if(labelReservations.some(r=>x+radius+2>r.x&&x-radius-2<r.x+r.w&&y+radius+2>r.y&&y-radius-2<r.y+r.h))return false;
        for(let step=3;step<steps-12;step+=3){
          const px=ax+(x-ax)*step/steps,py=ay+(y-ay)*step/steps;
          if(placedMemories.some(p=>Math.hypot(p[0]-px,p[1]-py)<14)||labelReservations.some(r=>px>=r.x-2&&px<=r.x+r.w+2&&py>=r.y-2&&py<=r.y+r.h+2))return false;
        }
        return true;
      };
      let [x,y]=(d.atlasPreset?curatedChoices.find(curatedClear):choices.find(([x,y])=>x>box.x+19&&x<box.x+box.w-23&&y>box.y+23&&y<box.y+box.h-19&&placedMemories.every(p=>Math.hypot(p[0]-x,p[1]-y)>=27)&&labelReservations.every(r=>x+12.5<r.x||x-12.5>r.x+r.w||y+12.5<r.y||y-12.5>r.y+r.h)&&((m.label!=='Molokini'&&data.region!=='hawaii')||leaderClear([x,y]))))||[ax,ay];
      // Saved review used the badge forty units below this place's geographic anchor.
      if(!d.atlasPreset&&data.id==='maui'&&m.sourceName==='Oneloa Beach'){x=ax+submittedAtlasLayout['icon:7:0'].dx;y=ay+40+submittedAtlasLayout['icon:7:0'].dy;}
      placedMemories.push([x,y]);
      if(x!==ax||y!==ay)svg+=`<path d="M${ax},${ay}L${x},${y}" stroke="${t.ink}" stroke-width=".65" stroke-opacity=".7"/><circle cx="${ax}" cy="${ay}" r="1.3" fill="${t.ink}"/>`;
      svg += `<g aria-label="${escape(m.label)}">`+memoryNumber(i+1,x,y,t,true);


      if(!d.memoryLayout&&!d.atlasPreset&&/haleakal[āa].*summit/i.test(m.label))svg+=text(ax+16,ay-7,m.label,13.5,`text-anchor="start" font-family="Baskerville,Georgia,serif" font-style="italic" stroke="${t.paper}" stroke-width="3" paint-order="stroke"`)+text(ax+16,ay+7,'Puʻuʻulaʻula · 10,023 ft',9,`text-anchor="start" font-family="Baskerville,Georgia,serif" stroke="${t.paper}" stroke-width="2" paint-order="stroke"`);
      svg+='</g>';
    });
    svg += '</g></g>';
    svg += borderCoordinates(p, t, data.id==='ibiza');
    const base = box.y + box.h;
    const memoryPanel=d.legend&&!d.climate&&!d.gazetteer&&(d.memoryLayout||d.markers.length>7);
    if (d.layout === 'gallery') svg += text(48, base + 78, d.title, Math.min(72, 1480 / Math.max(1, d.title.length)), titleStyle);
    svg += text(memoryPanel?78:48, memoryPanel?h-417+panelShift:base + (d.layout === 'atlas' ? 51 : 111), d.subtitle, Object.hasOwn(islandFooters,d.city)?9:12, `letter-spacing="${Object.hasOwn(islandFooters,d.city)?.6:1.3}" font-family="Baskerville,Georgia,serif"`);
    const center = p.unproject([box.x + box.w / 2, box.y + box.h / 2]);
    const coords = `${Math.abs(center[1]).toFixed(4)}° ${center[1] >= 0 ? 'N' : 'S'}  /  ${Math.abs(center[0]).toFixed(4)}° ${center[0] >= 0 ? 'E' : 'W'}`;
    svg += text(memoryPanel?78:(d.climate && data.climate?.waves || d.gazetteer && data.gazetteer) ? 400 : 48, memoryPanel?h-397+panelShift:base + (d.layout === 'atlas' ? ((d.climate && data.climate?.waves || d.gazetteer && data.gazetteer) ? 51 : 76) : 138), coords, (d.climate && data.climate?.waves || d.gazetteer && data.gazetteer) ? 8 : 11, 'letter-spacing="1" font-family="Baskerville,Georgia,serif"');
    if (d.compass) svg += compassRose(t, (data.id==='maui'||data.region==='hawaii'||data.id==='ibiza')?'engraved':d.compassStyle, 811, (data.region==='hawaii'||data.id==='maui'||data.id==='ibiza')&&!d.legend?base+65:(d.climate && data.climate?.waves || d.gazetteer && data.gazetteer) ? h-312 : (memoryPanel?h-412+panelShift:h-187), data.id==='ibiza'?.85:1);
    if(!d.memoryLayout&&!d.atlasPreset&&d.relief&&data.reliefBands?.length){
      const keyY=memoryPanel?base+36:base+48;
      svg+='<g data-relief-key="true" aria-label="Elevation and ocean depth color key" font-family="Baskerville,Georgia,serif">';
      for(const [kind,start,label,levels] of (data.reliefLegend||[['ocean',414,'Ocean depth · m',[3000,1500,500,100,0]],['land',540,'Land elevation · m',[0,250,750,1500,3000]]])){
        const colors=reliefColors(t,kind);if(kind==='ocean')colors.reverse();
        svg+=text(start+50,keyY,label,8,'text-anchor="middle"');
        colors.forEach((color,i)=>{svg+='<rect x="'+(start+i*21)+'" y="'+(keyY+5)+'" width="21" height="6" fill="'+color+'"/>';svg+=text(start+i*21+10.5,keyY+21,String(levels[i]),8,'text-anchor="middle"');});
      }
      svg+='</g>';
    }
    if(d.gazetteer && data.gazetteer){
      const top=h-294,rows=Math.max(1,Math.ceil(referenceBadges.length/3));
      svg+=`<g aria-label="Maui place index" font-family="Baskerville,Georgia,serif"><path d="M48,${top-8}H852" stroke="${t.ink}" stroke-opacity=".3"/>`+text(48,top+11,'An index of places',18,'font-style="italic"')+text(852,top+10,'ATLAS REFERENCES · A01–A'+String(data.gazetteer.length).padStart(2,'0'),9,'text-anchor="end" letter-spacing="1"');
      referenceBadges.forEach((item,i)=>{const col=Math.floor(i/rows),row=i%rows,x=48+col*275,y=top+35+row*15;svg+=text(x,y,item.code,11,`fill="${t.accent}"`)+text(x+29,y,item.name,11.5);});
      svg+=text(48,h-126,'Reference squares identify places; your personal memories use the larger illustrated pins.',9,'font-style="italic"')+'</g>';
    }
    if(d.climate && data.climate) {
      const c=data.climate, top=h-300;
      svg+=`<g aria-label="Kahului climate reference" font-family="Baskerville,Georgia,serif"><path d="M48,${top-10}H852" stroke="${t.ink}" stroke-opacity=".35"/>`;
      svg+=text(450,top+11,'The air, the sea & the seasons',20,'text-anchor="middle" font-style="italic"');
      const months=['Jan.','Feb.','Mar.','Apr.','May','June','July','Aug.','Sept.','Oct.','Nov.','Dec.'], start=277,step=47;
      months.forEach((month,i)=>{svg+=text(start+i*step,top+35,month,11,'text-anchor="middle"');});
      svg+=`<path d="M48,${top+42}H852" stroke="${t.ink}" stroke-width=".55"/>`;
      const entries=[['Rainfall · Kahului, inches',c.rainfall,2],['Mean air temperature · Kahului, °F',c.temperature,1],['Significant wave height · Pauwela, m',c.waves?.monthlyMeters,2]];
      entries.forEach(([label,values,precision],row)=>{if(!values)return;const y=top+59+row*19;svg+=text(48,y,label,11);values.forEach((v,i)=>{svg+=text(start+i*step,y,Number(v).toFixed(precision),11,'text-anchor="middle"');});});
      for(const i of [3,6,9])svg+=`<path d="M${start+(i-.5)*step},${top+24}V${top+100}" stroke="${t.ink}" stroke-opacity=".16" stroke-width=".5"/>`;
      svg+=text(48,top+109,'Air & rain: NOAA 1991–2020 normals. Ocean: monthly means of Pauwela buoy observations, 2024.',8,'font-style="italic"');
      const fy=top+120;
      svg+=`<path d="M48,${fy-7}H852" stroke="${t.ink}" stroke-opacity=".3"/>`;
      const row=(x,y,label,value)=>text(x,y,label,9,'font-family="Baskerville,Georgia,serif"')+text(x+235,y,value,10,'text-anchor="end" font-family="Baskerville,Georgia,serif"');
      svg+=row(48,fy+7,'Mean wind · Kahului',`${c.windMph} mph`);
      svg+=row(48,fy+23,'Relative humidity · 8 a.m. / 2 p.m.',`${c.humidity?.morning}% / ${c.humidity?.afternoon}%`);
      svg+=row(48,fy+39,'Normal annual rainfall',`${c.rainfall.reduce((a,b)=>a+b,0).toFixed(2)} in`);
      if(c.waves){
        svg+=row(325,fy+7,'Mean sea temperature',`${(c.waves.waterC*9/5+32).toFixed(1)}°F`);
        svg+=row(325,fy+23,'Mean offshore wave height',`${c.waves.meanMeters.toFixed(2)} m`);
        svg+=row(325,fy+39,'Pauwela record · 2024',`${(c.waves.coverage*100).toFixed(1)}% coverage`);
      }
      svg+=row(602,fy+7,'Highest point · Puʻuʻulaʻula','10,023 ft');
      svg+=row(602,fy+23,'Summit elevation · NPS','3,055 m');
      svg+=row(602,fy+39,'Island rank by area','2nd in Hawaiʻi');
      svg+=text(48,fy+54,'Air: Kahului normals & State Data Book 2024 · Ocean: Pauwela, 2024 observations · Offshore heights are not beach surf.',8,'font-family="Baskerville,Georgia,serif" font-style="italic"')+ '</g>';

    }
    {
      const y = h - 154;
      if(d.legend)svg += !d.climate&&!d.gazetteer ? text((d.memoryLayout||d.markers.length>7)?450:48,h-((d.memoryLayout||d.markers.length>7)?383-panelShift:177),d.atlasPreset?(d.markers.length===10?'TEN PLACES ON MAUI':'PLACES ON MAUI'):'PLACES TO REMEMBER',17,`font-family="Baskerville,Georgia,serif" letter-spacing="2.8" ${(d.memoryLayout||d.markers.length>7)?'text-anchor="middle"':''}`) : text(48,h-112,'PLACES TO REMEMBER',9,'letter-spacing="2"');
      const miles=data.id==='maui'||data.region==='hawaii',scale = scaleKey(p,miles?'miles':'meters',(miles||data.id==='ibiza')?85:145), scaleEnd=(miles||data.id==='ibiza')?754:852, x=scaleEnd-scale.length, sy=(miles||data.id==='ibiza')?(memoryPanel?h-412+panelShift:base+65):h-83;
      const scaleCenter=x+scale.length/2;
      svg += `<g data-cartographic-scale="graduated" aria-label="${miles?'Scale of Miles':'Map scale'}">`;
      if(Object.hasOwn(islandFooters,d.city)){
        const left=scaleCenter-scale.length/2,right=left+scale.length;
        svg+=text(scaleCenter,sy-17,data.id==='ibiza'?'ESCALA EN KILÓMETROS':'SCALE OF MILES',7,'text-anchor="middle" letter-spacing="1.25" font-family="Baskerville,Georgia,serif"');
        svg+=`<path data-scale-engraving="true" d="M${left-7},${sy}H${right+7}M${left},${sy+3}H${right}" fill="none" stroke="${t.ink}" stroke-width=".6"/>`;
        for(let i=0;i<=10;i++){const q=left+scale.length*i/10,major=i%5===0;
          svg+=`<path d="M${q},${sy-(major?5:2)}V${sy+3}" stroke="${t.ink}" stroke-width="${major?.8:.4}"/>`;
          if(major)svg+=text(q,sy+15,String(Number(((data.id==='ibiza'?scale.meters/1000:scale.value)*i/10).toFixed(2))),9,'text-anchor="middle" font-family="Baskerville,Georgia,serif"');
        }
        for(const q of [left-7,right+7])svg+=`<path d="M${q},${sy-1.8}l1.8,1.8 -1.8,1.8 -1.8,-1.8Z" fill="${t.ink}"/>`;
      }else{
      svg += text(scaleCenter,sy-17,miles?'Scale of Miles':scale.meters>=1000?'Scale of Kilometres':'Scale of Metres',11,'text-anchor="middle" font-family="Baskerville,Georgia,serif" font-style="italic"');
      
      for(let i=0;i<4;i++) svg+=`<rect x="${x+i*scale.length/4}" y="${sy}" width="${scale.length/4}" height="6" fill="${i%2===0?t.ink:t.paper}" stroke="${t.ink}" stroke-width=".7"/>`;
      [0,.25,.5,.75,1].forEach(f=>{svg+=`<path d="M${x+scale.length*f},${sy-4}v10" stroke="${t.ink}" stroke-width=".7"/>`;if((!miles&&data.id!=='ibiza')||f===0||f===.5||f===1)svg+=text(x+scale.length*f,sy+17,`${Number((miles?scale.value*f:scale.meters*f/(scale.meters>=1000?1000:1)).toFixed(2))}`,9,'text-anchor="middle" font-family="Baskerville,Georgia,serif"');});
      }
      svg+='</g>';
    }
    if(d.legend){
      const spacious=!d.climate&&!d.gazetteer,ten=spacious&&(d.memoryLayout||d.markers.length>7),columns=ten?2:!spacious&&d.markers.length>8?5:d.markers.length>5?4:3;
      if(spacious&&!d.markers.length)for(let i=0;i<5;i++){const x=48+i%3*268,y=h-136+Math.floor(i/3)*48;svg+=`<path d="M${x},${y}h225" stroke="${t.ink}" stroke-opacity=".15" stroke-width=".6"/>`;}
      if(ten)svg+=`<path d="M66,${h-365+panelShift}H834M66,${h-362+panelShift}H834M450,${h-348+panelShift}V${h-62}" stroke="${t.ink}" stroke-opacity=".24" stroke-width=".6"/>`;
      // Reserve extra panel height so maximum-length entries retain a visible gap.
      d.markers.forEach((m,i)=>{
        const rows=Math.max(1,Math.ceil(d.markers.length/2)),col=ten?Math.floor(i/(data.id==='ibiza'?rows:5)):i%columns,row=ten?i%(data.id==='ibiza'?rows:5):Math.floor(i/columns);
        const x=(ten?66:48)+col*(ten?402:spacious?(columns===4?201:268):(columns===5?164:columns===4?165:205)),y=h-(ten?345-panelShift:spacious?140:94)+row*(ten?(data.id==='ibiza'?(rows===5?58:72):58):spacious?48:23);
        const tx=x+(ten?24:22),nameSize=ten?(d.memoryLayout||d.atlasPreset?15.5:data.id==='ibiza'?16:14):spacious?12:10;
        // Anchor every badge to the same cap-height center, not each name’s glyph bounds.
        // Accents and descenders must not move a row relative to its opposite column.
        const capBounds=lettering?.bounds('H',nameSize,'regular',0);
        const badgeY=y+(capBounds?capBounds.y+capBounds.h/2:-nameSize*.32);
        const headingBounds=lettering?.bounds(m.label,nameSize,'regular',.35);
        const entryTop=y+(headingBounds?.y??-nameSize*.72);
        const headingBottom=headingBounds?entryTop+headingBounds.h:y+nameSize*.2;
        let entryBottom=headingBottom;
        svg+=`<g data-memory-heading="true" data-memory-column="${col}" data-memory-row="${row}" aria-label="${escape(m.label)}" data-heading-size="${nameSize}">`;
        if(lettering)svg+=text(tx,y,m.label,nameSize,'opacity="0"')+lettering.paths(m.label,tx+lettering.measure(m.label,nameSize,'regular',.35)/2,y,nameSize,'regular',t.ink,'none',.35);
        else svg+=text(tx,y,m.label,nameSize,'font-family="EB Garamond,Georgia,serif"');
        svg+='</g>';
        if(spacious&&(m.description||m.note)){
          const prose=[m.description,m.note].filter(Boolean).join(' ');
          const columnWidth=ten?342:columns===4?173:239,maxLines=!d.memoryLayout&&ten&&rows<=4&&data.id==='ibiza'?4:3;
          const fitted=fitMemoryProse(prose,columnWidth,maxLines,ten?(d.memoryLayout||d.atlasPreset?11.5:data.id==='ibiza'?13:10.25):9.5),bodySize=ten?fitted.size:9.5;
          const measure=value=>lettering?lettering.measure(value,bodySize,'regular',0):value.length*bodySize*.48;
          const shown=fitted.lines.slice(0,maxLines);
          if(fitted.overflow)shown[shown.length-1]=shown[shown.length-1].replace(/[.,;:]$/,'')+'…';
          shown.forEach((line,j)=>{
            const ly=y+(d.memoryLayout||d.atlasPreset?14:data.id==='ibiza'?15:13)+j*(d.memoryLayout||d.atlasPreset?13.5:data.id==='ibiza'?14:12.5);
            const lineBounds=ten&&lettering?lettering.bounds(line,bodySize,'regular',0):null;
            entryBottom=Math.max(entryBottom,ly+(lineBounds?lineBounds.y+lineBounds.h:bodySize*.22));
            if(ten&&lettering){
              svg+=`<g data-review-label="${escape(line)}">`+text(tx,ly,line,bodySize,'opacity="0" data-memory-prose="true"');
              svg+=lettering.paths(line,tx+measure(line)/2,ly,bodySize,'regular',t.ink,'none',0)+'</g>';
            }else svg+=text(tx,ly,line,bodySize,'font-family="Baskerville,Georgia,serif"');
          });
        }

        svg+=`<g data-legend-number="${i+1}" data-entry-top="${entryTop}" data-entry-bottom="${entryBottom}" data-heading-bottom="${headingBottom}">`+memoryNumber(i+1,x+9,badgeY,t,false)+'</g>';
      });
    }
    // Keep the customer's dedication on the face. Source credits are supplied
    // separately from the artwork, including the owner's physical back stamp.
    const footerDates=d.legend&&d.memoryLayout&&d.visitDates!==curated.name?d.visitDates:'';
    if(d.legend&&d.memoryLayout){
      if(d.dedication||footerDates){
        svg+=`<path d="M66,${h-50}H834" stroke="${t.ink}" stroke-opacity=".25" stroke-width=".6"/>`;
        if(d.dedication)svg+=text(66,h-27,d.dedication,13,'font-family="Georgia,serif" font-style="italic"');
        if(footerDates)svg+=text(834,h-27,footerDates,13,'text-anchor="end" font-family="Georgia,serif" font-style="italic"');
      }
    }else if(!d.atlasPreset||d.dedication){
      svg += `<path d="M${66},${h - (d.atlasPreset?62:50)}H${834}" stroke="${t.ink}" stroke-opacity=".25" stroke-width=".6"/>`;
      if(d.dedication)svg += text(66, h - (d.atlasPreset?48:27), d.dedication, 13, 'font-family="Georgia,serif" font-style="italic"');
    }
    if(d.atlasPreset==='maui-highlights'&&d.socialFooter){
      const footerSize=13.3,footerY=h-20;
      const footer=[['Make your own @ pathfindr.world/prints',66,'start'],['Instagram @pathfindrmaps',450,'middle'],['Facebook Pathfindr Maps',834,'end']];
      svg+='<g data-print-attribution="true" aria-label="Pathfindr website and social accounts">';
      for(const [copy,at,align] of footer){
        const width=lettering?.measure(copy,footerSize,'regular',0)||0,center=align==='start'?at+width/2:align==='end'?at-width/2:at;
        svg+=text(at,footerY,copy,footerSize,`text-anchor="${align}" font-family="EB Garamond,Georgia,serif" ${lettering?'opacity="0"':''}`);
        if(lettering)svg+=lettering.paths(copy,center,footerY,footerSize,'regular',t.ink,'none',0);
      }
      svg+='</g>';
    }
    if(data.id==='ibiza')svg+='<metadata>Coastline: OpenStreetMap (ODbL). Terrain: AWS Terrain Tiles / Skadi. Ocean: NOAA ETOPO1 (1 arc-minute), via PacIOOS. Decorative map, not for navigation.</metadata>';
    else if(data.landPolygons)svg+='<metadata>Shoreline: Hawaiʻi Statewide GIS. Contours: University of Hawaiʻi (UH HMRG / PacIOOS). Art print, not for navigation. Full source credits are retained in the print data documentation.</metadata>';
    if(d.texture) {
      svg+=`<defs><filter id="paper-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="3" seed="17" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><pattern id="paper-fibers" width="83" height="71" patternUnits="userSpaceOnUse"><path d="M9 13l3 .4m37 29l5 -.7M24 61l2 .5M73 18l4 -.3" stroke="${t.ink}" stroke-width=".45" opacity=".13"/></pattern></defs><rect width="${w}" height="${h}" filter="url(#paper-grain)" opacity=".055" pointer-events="none"/><rect width="${w}" height="${h}" fill="url(#paper-fibers)" pointer-events="none"/>`;
    }
    // Apply the approved Maui atlas layout to every palette and output path; shared Hawaiʻi header v2 for personal atlases and standalone maps.
    const composed=applyMauiAtlasReview(svg + '</g></svg>',d,h,false,null,true);
    const localized=data.locale==='es'?spanishEdition(composed,d):composed;
    return localized;
  }
  // Translate after the shared approved layout so its stable review keys remain valid.
  function spanishEdition(svg,d){
    const arc=d.legend?'UN ATLAS PERSONAL':'UN ATLAS INSULAR';
    svg=svg.replace(/<g data-review-label="(?:A PERSONAL ATLAS|AN ISLAND ATLAS)">[\s\S]*?<\/g>/,()=>'<g data-review-label="'+arc+'">'+[...arc].map((letter,i)=>{const dx=(i-(arc.length-1)/2)*9,x=450+dx,y=29+dx*dx*.002;return `<text x="${x}" y="${y}" font-size="10" text-anchor="middle" transform="rotate(${Math.atan(dx*.004)*180/Math.PI},${x},${y})" font-family="Baskerville,Georgia,serif">${letter}</text>`;}).join('')+'</g>');
    const translations={'FOR THE ISLAND OF':'DE LA ISLA DE','LAND &amp; OCEAN · 2026 EDITION':'TIERRA Y MAR · EDICIÓN 2026','Places &amp; Recollections':'Lugares y recuerdos','Places &amp; recollections':'Lugares y recuerdos','Land &amp; Ocean':'Tierra y mar','Aloha ʻĀina':'Alma mediterránea','PLACES TO REMEMBER':'LUGARES PARA RECORDAR','Scale of Kilometres':'Escala en kilómetros','Scale of Metres':'Escala en metros'};
    for(const [en,es] of Object.entries(translations))svg=svg.replaceAll('>'+en+'<','>'+es+'<');
    return svg.replaceAll('data-header-ornament="plumeria"','data-header-ornament="almendro"');
  }
  // Individually drawn numerals, rather than distressed font outlines.
  const penDigits={
    '0':'M4.3 .8C1.1 .1 .5 4.5 1 7.2C1.4 9.6 4.1 9.9 5 6.4C5.8 3.6 6 .8 4.3 .8',
    '1':'M1.1 2.8 4 .7 2.5 9.2M.9 9.4l3.4-.2',
    '2':'M.8 2.7C1.8-.5 5.7 .2 5.2 2.9C4.9 4.9 1.2 7 .5 9.1L5.2 8.8',
    '3':'M1 1.5C5.2-.6 6.1 2.4 2.9 4.3C6.8 3.9 5.7 9.9 .6 8.9',
    '4':'M4.6 .6 .5 6.3 6 6M4.7 2.2 3.6 9.5',
    '5':'M5.7 1 1.9 1.1 1.2 4.7C5.8 2.7 6.9 9.7 .6 9',
    '6':'M5.6 .7C2.1 1.1-.1 6.8 1.5 8.8C3.5 11 6.5 7.1 4.9 5.4C3.8 4.2 2.1 5.1 1.1 6.2',
    '7':'M.5 1.3 6 1 2.5 9.3M2 5.2l3.4-.3',
    '8':'M3.2 4.5C-1.6 2.7 3.7-1.4 5.2 1.8C6 3.7 1.2 5.2 .8 7.4C.2 10.1 5.6 9.7 5.2 7.3C5 6 3.4 5.1 3.2 4.5',
    '9':'M4.8 4.8C.7 7.1 .1 2.7 2.8 1C6.7-1.4 5.4 6.5 2.2 9.4'
  };
  function memoryNumber(n,x,y,t,mapMarker){
    const r=mapMarker?10.5:9,size=n===10?(mapMarker?11.5:10):(mapMarker?13.5:12);
    const digits=String(n),bounds=lettering?.bounds(digits,size,'regular',0);
    const baseline=bounds?y-bounds.y-bounds.h/2:y+size*.3;
    const center=bounds?x-bounds.x-bounds.w/2:x;
    const glyphs=lettering?lettering.paths(digits,center,baseline,size,'regular',t.paper,'none',0):'';
    return `<g data-memory-style="engraved-roundel"><circle ${mapMarker?`data-memory-number="${n}"`:''} cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r}" fill="${t.ink}" stroke="${t.paper}" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="${r-1.8}" fill="none" stroke="${t.paper}" stroke-width=".35" opacity=".65"/><text x="${x}" y="${baseline}" text-anchor="middle" font-family="EB Garamond,Georgia,serif" font-size="${size}" fill="${t.paper}" stroke="none" font-weight="400" letter-spacing="0" ${lettering?'opacity="0"':''}>${n}</text>${glyphs}</g>`;
  }
  function penNumber(n,x,y,t){
    const digits=String(n),scale=digits.length>1?.77:.93,width=digits.length*6.4- .4;
    return `<g aria-label="${n}" transform="translate(${x-width*scale/2},${y-4.7*scale}) scale(${scale})" fill="none" stroke="${t.ink}" stroke-width=".82" stroke-linecap="round" stroke-linejoin="round">${[...digits].map((digit,j)=>`<path transform="translate(${j*6.4},0)" d="${penDigits[digit]}"/>`).join('')}</g>`;
  }
  function memoryIllustration(icon,x,y,w,h,t){
    return `<g data-cartographic-symbol="${icon}" transform="translate(${x+w/2-10},${y+h/2-10})" fill="${t.ink}" stroke="${t.paper}" stroke-width="2.5" paint-order="stroke" stroke-linejoin="round">${mapSymbols[icon]||mapSymbols.favorite}</g>`;
  }
  // Solid, compact signs remain legible at small print sizes. No badges or raster art.
  const mapSymbols={
    favorite:'<circle cx="10" cy="10" r="3.5"/>',
    home:'<path d="M2 9 10 2 18 9H15V18H11V12H8V18H5V9Z"/>',
    stay:'<path d="M4 3H16V18H12V12H8V18H4Z"/>',
    coffee:'<path d="M3 5H14V7H17V12H13C11 18 3 16 3 11ZM14 9V10H15V9ZM2 17H16V19H2Z"/>',
    food:'<path d="M3 2H5V7H6V2H8V7H9V2H11V8L8 11V19H6V11L3 8ZM15 2H18V19H16V12H13V7Z"/>',
    crater:'<path d="M18 3C10-2 1 3 1 11C1 18 11 21 18 16C11 18 5 15 5 10C5 5 11 1 18 3Z"/>',
    mountain:'<path fill-rule="evenodd" d="M10 1 20 19H0ZM10 7 5 16H15Z"/>',
    valley:'<path d="M0 3H5L10 15 15 3H20L11 20H9Z"/>',
    road:'<path d="M6 1C20 6 1 11 13 19H17C4 10 23 6 10 1Z"/>',
    bay:'<path d="M1 3H4C4 17 16 17 16 3H19C19 21 1 21 1 3Z"/>',
    beach:'<path d="M1 6Q5 2 10 6T19 6V9Q15 13 10 9T1 9ZM1 13Q5 9 10 13T19 13V16Q15 20 10 16T1 16Z"/>',
    park:'<path d="M10 0 16 7H13L18 12H13L19 17H12V20H8V17H1L7 12H2L7 7H4Z"/>',
    turtle:'<path d="M9 4C7 0 13 0 11 4L14 6C20 1 23 4 15 9L14 13C20 17 17 19 12 15L10 19 8 15C3 19 0 17 6 13L5 9C-3 4 0 1 6 6Z"/>',
    lava:'<path d="M1 13 5 5 10 10 14 2 19 13ZM1 16H19V19H1Z"/>'
  };
  const icons = {
    home:'<path d="M1 7L8 1l7 6M3 6v9h4v-5h3v5h3V6M10 3V1h2v4"/>',
    stay:'<path d="M1 15h14M3 15V5l5-3 5 3v10M6 15v-4h4v4M5 7h1m4 0h1M5 9h1m4 0h1"/>',
    coffee:'<path d="M2 5h9v5a4 4 0 0 1-9 0ZM11 6h2a2 2 0 0 1 0 4h-2M1 15h12M5 3c-2-1 1-1 0-3M8 3c-2-1 1-1 0-3"/>',
    food:'<path d="M2 8c4-6 8-4 10 0-2 4-6 6-10 0ZM12 8l3-4v8ZM5 5c2 1 2 5 0 6M6 3l3-1 1 2M6 13l3 1 1-2"/><circle cx="4" cy="7" r=".5"/>',
    favorite:'<path d="M8 1C1 1 1 8 8 15c7-7 7-14 0-14Z"/><circle cx="8" cy="6" r="2"/>',
    crater:'<path d="M13 2C5 0 0 6 3 11c2 3 7 4 11 0C8 13 5 10 6 7c1-3 4-4 7-5ZM2 15h3m2 0h6M1 6l2 1M2 10l2-1M5 12l1-2M9 13v-2"/>',
    road:'<path d="M4 1c14 3-9 6 2 9s3 4 2 5M7 1c14 3-9 6 2 9s3 4 2 5M1 10l1-3 2 3M13 6l1-3 2 3"/>',
    mountain:'<path d="M1 14L8 2l7 12ZM5 7l2 2 1-2 2 1M8 2l1 5M8 9l-2 4M10 10l2 3M1 16h14"/>',
    valley:'<path d="M1 12l4-10 3 9M8 11l3-6 4 7M5 2l1 6M10 16c-7-2 0-3-3-5M1 14h3m8 0h3M2 9l2 1"/>',
    bay:'<path d="M1 2c2 11 12 11 14 0M3 2c2 8 8 8 10 0M5 12c2-2 3 2 5 0s3 2 5 0M1 15c2-2 3 2 5 0s3 2 5 0"/>',
    beach:'<path d="M1 8c1-8 13-8 14 0-2-2-3-2-5 0-2-2-3-2-5 0-2-2-3-2-4 0ZM8 2v12M8 2C5 3 5 6 5 8M8 2c3 1 3 4 2 6M2 15c4-2 8-2 12 0"/>',
    park:'<path d="M8 15V8m0 3-3-3m3 1 3-3M4 10C0 10 0 5 3 5c-1-4 4-5 5-2 3-4 7 0 5 3 4 3 0 6-3 4M2 15h12"/>',
    turtle:'<ellipse cx="8" cy="8" rx="4" ry="5"/><path d="M6 5l4 1 1 4-3 2-3-3ZM7 3V1h2v2M4 5C0 1 0 6 4 7m8-2c4-4 4 1 0 2M4 10l-2 4 4-2m6-2 2 4-4-2M8 13v2"/>',
    lava:'<path d="M1 10l3-5 4 4 3-7 4 8M2 13h1m2-2h1m2 2h1m2-2h1m2 2h1M1 16c3-2 4 2 7 0s4 2 7 0M4 5l1 4m6-7 1 6"/>'
  };
  function fitMemoryProse(value,width=342,maxLines=3,startSize=10.25){
    const prose=String(value||'').trim(),measure=(value,size)=>lettering?lettering.measure(value,size,'regular',0):value.length*size*.48;
    let result;
    for(const size of [startSize]){
      const lines=[];let line='',longWord=false;
      for(const word of prose.split(/\s+/).filter(Boolean)){if(measure(word,size)>width)longWord=true;if(line&&measure(line+' '+word,size)>width){lines.push(line);line=word;}else line+=(line?' ':'')+word;}
      if(line)lines.push(line);result={lines,size,overflow:longWord||lines.length>maxLines};if(!result.overflow)return result;
    }return result;
  }
  // Display fixtures only: preserve sourced complete sentences, omit fictional memories.
  // Never call this on a customer's saved entries.
  function samplePlaces(markers){
    return markers.map(marker=>({...marker,description:String(marker.description||'').trim(),note:''}));
  }

  function memoryCopyFit(description,note,count=10){
    const maxLines=3,prose=[description,note].filter(Boolean).join(' '),fitted=fitMemoryProse(prose,342,maxLines,11.5);
    const inkWidth=lettering?fitted.lines.reduce((sum,line)=>sum+lettering.measure(line,11.5,'regular',0),0):prose.length*11.5*.48;
    const density=Math.min(1,inkWidth/(342*maxLines));
    return {...fitted,maxLines,density,characters:prose.length};
  }
  // Public proof only. Commerce deliberately calls render() for the clean purchased file.
  function watermark(svg) {
    if(svg.includes('data-preview-watermark'))return svg;
    const view=svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    const width=view?Number(view[1]):900,height=view?Number(view[2]):1125;
    const marks=`<text x="${width/2}" y="${height-10}" text-anchor="middle" font-family="Georgia,serif" font-size="8" letter-spacing="1" fill="#657167" fill-opacity=".8">Pathfindr · Preview</text>`;
    return svg.replace('</svg>',`<g data-preview-watermark="true" aria-hidden="true" pointer-events="none">${marks}</g></svg>`);
  }
  return { implementedReviews:[{"catalogId":"maui","edition":"map","revision":"775a4018dc1a692c2e4994d0f3f36d76a9e1f4e37ada6f7e0934e30346d1284f","edits":{"text:Molokaʻi:0":{"dx":-11.832621663412056,"dy":-52.81256867440561,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location"},"text:Kealaikahiki Channel:0":{"dx":20.28721412325686,"dy":-4.073569536841546,"scale":1,"rotation":37.701854499426645,"bend":0,"note":"","scope":"location"},"icon:100 m depth:1":{"dx":-40.56633814474367,"dy":24.99802782075176,"scale":1,"rotation":0,"bend":0,"note":"","scope":"design"},"icon:100 m depth:0":{"dx":0,"dy":-0.12301385100568041,"scale":1,"rotation":0,"bend":0,"note":"remove","scope":"design"},"text:Kahoʻolawe:0":{"dx":0.5905673790748551,"dy":-5.437108945897421,"scale":1,"rotation":-11.625575233293034,"bend":0,"note":"","scope":"location"},"text:Lānaʻi:0":{"dx":-1.5589484839329089,"dy":5.72962218815087,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location"},"text:ʻAlenuihāhā Channel:0":{"dx":0.23312769434824077,"dy":17.870892275511096,"scale":1,"rotation":18.146883565969574,"bend":0,"note":"","scope":"location"},"text:Kahului Bay:0":{"dx":21.823666204696963,"dy":17.247852396399367,"scale":1,"rotation":9.172998676659631,"bend":0,"note":"","scope":"location"},"text:Māʻalaea Harbor:0":{"dx":5.267412767651194,"dy":-1.2154171803456393,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location"},"text:Pailolo Channel:0":{"dx":-0.2613166594003644,"dy":-12.494174693753735,"scale":0.90888932218241,"rotation":31.080005093450154,"bend":0,"note":"","scope":"location"},"text:ʻAuʻau Channel:0":{"dx":-11.957355166584165,"dy":-5.520394788761735,"scale":0.9248163990175852,"rotation":3.8477098721787115,"bend":0,"note":"","scope":"location"},"text:Waiheʻe:0":{"dx":0,"dy":0.1501373968420694,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location"},"text:Pacific Ocean:0":{"dx":-112.36599389084358,"dy":-157.80736086783804,"scale":1,"rotation":0,"bend":0,"note":"","scope":"location"}}}], implementedReview:{...{"catalogId": "maui", "edition": "atlas", "revision": "9a25cbdfbef1f969b3e1f9d9dd0ee1b3360c9eef6ea7b47215009c610e89b64e", "edits": {"text:ʻAlalākeiki Channel:0": {"dx": 8.937633810189027, "dy": 14.824805676278402, "scale": 1.3251992408381634, "rotation": 25.325098210403894, "bend": 0, "note": "", "scope": "design"}, "icon:7:0": {"dx": 15.176897389824717, "dy": -39.25563293012965, "scale": 1, "rotation": 0, "bend": 0, "note": "", "scope": "design"}, "text:Oneloa Beach:0": {"dx": -0.029393091936640303, "dy": -4.7760725320983966, "scale": 1, "rotation": 0, "bend": 0, "note": "", "scope": "design"}, "text:Pacific Ocean:0": {"dx": 0.13330559952987642, "dy": 6.387661613329726, "scale": 1, "rotation": 0, "bend": 0, "note": "", "scope": "design"}, "text:Keālia Pond:0": {"dx": 20.09633055415304, "dy": -1.8550751929404896, "scale": 1.0260020303866515, "rotation": 0, "bend": 0, "note": "", "scope": "design"}, "text:Māʻalaea Harbor:0": {"dx": -11.494772601287593, "dy": 0.20697148858857872, "scale": 1.4383482400877359, "rotation": 0, "bend": 0, "note": "", "scope": "design"}}},layout:mauiAtlasReview,sharedLayout:submittedAtlasLayout,latestLayouts:latestMauiReviews}, productDesign, editionData, editionDesign, samplePlaces, memoryCopyFit, formatPlaceName, placeHeadingFits, tripRange, familyFooter, validTripDate, watermark, fitMemoryProse, themes, sizes, defaults, normalize, render, projection, scaleKey, escape, icons };
});
