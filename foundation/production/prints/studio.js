/* The editor is independent of the game loop; only explicit route imports cross over. */
(() => {
  'use strict';
  const R = window.PrintRenderer, $ = id => document.getElementById(id), storageKey = 'pathfindr-print-design-v1';
  let design = R.normalize(), savedStory = 'place', mapData, pendingPin = false, editingMarker = null, frame = 0, loadId = 0, quoteId = 0, quoteReady = false, checkoutBusy = false;
  const cache = new Map();
  try { const saved = JSON.parse(localStorage.getItem(storageKey)); if (saved?.v === 1) { design = R.normalize(saved); savedStory = ['home', 'trip', 'place'].includes(saved.story) ? saved.story : 'place'; } } catch { /* The editor also works with storage disabled. */ }
  // Migrate only the old demo copy; preserve all customer-written recollections.
  if(design.city==='maui')for(const marker of design.markers){const sample=window.MauiMemories?.find(p=>p.label===marker.label);if(sample&&!marker.description)marker.description=sample.description;if(sample&&(marker.note===sample.previousMemory||marker.note===sample.previousNote||marker.note===sample.shortNote))marker.note=sample.note;}
  function error(message = '') { $('design-error').textContent = message; $('design-error').hidden = !message; }
  function save() { try { localStorage.setItem(storageKey, JSON.stringify({ ...design, story: $('story').value })); $('save-state').textContent = 'Design saved on this device.'; } catch { $('save-state').textContent = 'Device storage is unavailable. Save a design file to keep your work.'; } }
  function sync() {
    $('custom-city-option').hidden = design.city !== 'custom';
    $('apply-area').hidden = design.city !== 'custom';
    if (design.city === 'custom') $('custom-city-option').textContent = design.location.name;
    for (const key of ['city', 'title', 'subtitle', 'dedication', 'layout', 'size', 'zoom', 'compassStyle', 'roads', 'townDetail']) $(key).value = design[key];
    $('road-weight').value = design.roadWeight;
    $('label-scale').value=design.labelScale;$('label-scale-value').textContent=Math.round(design.labelScale*100)+'%';
    $('gazetteer').disabled=!mapData?.gazetteer;
    $('climate').disabled=!mapData?.climate;
    for(const k of ['bathymetry','terrain','coastlines'])$(k).disabled=!mapData?.landPolygons;
    $('marine-hint').textContent=mapData?.landPolygons?'HMRG / PacIOOS elevation data, sampled at approximately 300 m. Depth labels are meters.':'Coast and contour layers are available in the Maui atlas.';
    $('compassStyle').disabled = !design.compass;
    for (const key of ['legend', 'compass', 'buildings', 'streets', 'districts', 'bathymetry', 'terrain', 'coastlines', 'texture', 'climate', 'gazetteer', 'features']) $(key).checked = design[key];
    $('zoom-value').value = `${design.zoom.toFixed(2)}×`;
    $('dimensions').textContent = R.sizes[design.size].label.toUpperCase();
    $('poster-caption').textContent = `${design.title || mapData?.name || ''} / ${R.themes[design.theme].name.toUpperCase()}`;
    document.querySelectorAll('[data-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === design.theme)));
    $('markers').replaceChildren();
    design.markers.forEach((marker, i) => {
      const li=document.createElement('li'),label=document.createElement('span'),edit=document.createElement('button'),remove=document.createElement('button');
      label.textContent=`${i+1}. ${marker.label}`;edit.textContent='Edit';edit.setAttribute('aria-label',`Edit ${marker.label}`);
      edit.onclick=()=>{editingMarker=i;pendingPin=false;$('poster-wrap').classList.remove('pin-mode');$('marker-label').value=marker.label;$('marker-note').value=marker.note;$('marker-description').value=marker.description||'';$('marker-icon').value=marker.icon;sync();$('marker-label').focus();};
      remove.textContent='Remove';remove.setAttribute('aria-label',`Remove ${marker.label}`);remove.onclick=()=>{design.markers.splice(i,1);editingMarker=null;design.routes=[];change();};
      li.append(label,edit,remove);$('markers').append(li);
    });
    $('maui-ten').hidden=design.city!=='maui';
    $('cancel-marker-edit').hidden=editingMarker===null;
    $('add-marker').textContent=editingMarker===null?'Place a numbered pin ＋':'Save place';
    $('remove-route').hidden = !design.route.length && !design.routes.length;
    $('add-marker').disabled = (design.markers.length >= 10 && editingMarker===null) || !mapData;
    $('connect-routes').disabled = design.markers.length < 2 || !mapData || mapData.detail === 'regional';
    if(mapData?.detail === 'regional') $('route-status').textContent='Regional view shows major roads and towns. Choose an area of 8 km or smaller to connect pins along local streets.';
    $('buildings').disabled = !mapData?.buildings?.length;
  }
  function draw() { frame = 0; if (!mapData || mapData.id !== design.city) return; $('poster').innerHTML = R.watermark(R.render(mapData, design)); }
  function change() { design = R.normalize(design); if (mapData) { const p = R.projection(mapData, design); design.offsetX = p.offsetX; design.offsetY = p.offsetY; } sync(); save(); if (!frame) frame = requestAnimationFrame(draw); quoteReady = false; }
  async function placeApi(body) {
    const response=await fetch('/api/print-places',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(90000)});
    if(!(response.headers.get('content-type')||'').includes('application/json'))throw Error('Place search requires the Print Studio server. Start it with npm run start:prints.');
    const result=await response.json();if(!response.ok)throw Error(result.error||'This place could not load.');return result;
  }
  async function loadCity(city, reset = false, target = design) {
    const id=++loadId, previous=mapData;error();$('map-loading').hidden=false;$('map-loading').textContent='Drawing streets and places…';$('poster').classList.add('loading');$('review-print').disabled=true;$('download').disabled=true;$('place-search').disabled=true;
    try {
      let next;
      if(city==='custom') {
        const key=JSON.stringify(target.location);
        next=cache.get(key) || (await placeApi({action:'map',location:target.location})).map;
        cache.set(key,next);
      } else {if(!cache.has(city)){const response=await fetch(`data/${city}.json`);if(!response.ok)throw Error('This city could not load. Try again.');cache.set(city,await response.json());}next=cache.get(city);}
      if(id!==loadId)return;
      mapData=next;if(city==='custom'){$('place-area').value=target.location.radius;$('place-area').onchange();}design=R.normalize({...target,city,...(city==='custom'?{mapRevision:next.revision}:{})});
      if(reset)Object.assign(design,{title:mapData.name.toUpperCase().slice(0,34),subtitle:mapData.subtitle.toUpperCase().slice(0,65),zoom:1,offsetX:0,offsetY:0,markers:[],routes:[],route:[]});
      editingMarker=null;pendingPin=false;$('poster-wrap').classList.remove('pin-mode');change();draw();return true;
    } catch(e) {if(id!==loadId)return false;mapData=previous;error(e.name==='TimeoutError'?'This map is taking too long. Try a smaller area.':e.message);sync();return false;}
    finally {if(id===loadId){$('map-loading').hidden=true;$('poster').classList.remove('loading');$('review-print').disabled=!mapData;$('download').disabled=!mapData;$('place-search').disabled=false;}}
  }
  $('place-area').onchange=()=>{$('area-hint').textContent=Number($('place-area').value)>4000?'Regional view: major roads and towns. Local street routing is available in smaller areas.':'Local streets and neighborhood detail.';};
  $('apply-area').onclick=async()=>{
    if(design.city!=='custom')return;
    $('apply-area').disabled=true;
    const ok=await loadCity('custom',false,{...design,location:{...design.location,radius:Number($('place-area').value)},zoom:1,offsetX:0,offsetY:0});
    if(ok)$('place-search-status').textContent='Map area updated. Your pins are preserved.';
    $('apply-area').disabled=false;
  };
  let previousDesign=null;
  $('previous-place').onclick=async()=>{if(!previousDesign)return;const target=previousDesign;if(await loadCity(target.city,false,target)){previousDesign=null;$('previous-place').hidden=true;$('place-search-status').textContent='Previous design restored.';}};
  let searchId=0;
  $('place-search-form').onsubmit=async e=>{
    e.preventDefault();const id=++searchId,query=$('place-query').value.trim();if(query.length<3)return;
    $('place-search').disabled=true;$('place-results').replaceChildren();$('place-search-status').textContent='Finding matching places…';
    try {const {results}=await placeApi({action:'search',query});if(id!==searchId)return;
      $('place-search-status').textContent=results.length?'Choose a place to build its map. Changing places starts a new map; save your current design first if you want to keep it.':'No matches. Try adding a city or country, or a nearby landmark.';
      for(const place of results){const li=document.createElement('li'),button=document.createElement('button'),name=document.createElement('strong'),detail=document.createElement('span');button.type='button';name.textContent=place.name;detail.textContent=place.description;button.append(name,detail);button.onclick=async()=>{
        for(const b of $('place-results').querySelectorAll('button'))b.disabled=true;
        $('place-search-status').textContent='Drawing your map. Detailed areas can take up to a minute…';
        const prior=R.normalize(design);
        const ok=await loadCity('custom',true,{...design,city:'custom',location:{...place,radius:Number($('place-area').value)}});
        $('place-search-status').textContent=ok?`${place.name} is ready. Add your places below.`:'Could not load this area. Try again or choose a smaller map.';
        if(ok){previousDesign=prior;$('previous-place').hidden=false;$('place-results').replaceChildren();}else for(const b of $('place-results').querySelectorAll('button'))b.disabled=false;
      };li.append(button);$('place-results').append(li);}
    }catch(e){$('place-search-status').textContent=e.message;}finally{if(id===searchId)$('place-search').disabled=false;}
  };
  for (const [key, theme] of Object.entries(R.themes)) {
    const button = document.createElement('button'); button.className = 'palette'; button.dataset.theme = key; button.setAttribute('aria-label', theme.name); button.innerHTML = `<span class="palette-art" style="--paper:${theme.paper};--water:${theme.water};--road:${theme.major}"></span><span class="palette-name">${R.escape(theme.name)}</span>`; button.onclick = () => { design.theme = key; change(); }; $('palettes').append(button);
  }
  for (const key of ['title', 'subtitle', 'dedication', 'layout', 'size', 'zoom', 'compassStyle', 'roads', 'townDetail']) $(key).addEventListener('input', () => { design[key] = key === 'zoom' ? Number($(key).value) : $(key).value; change(); });
  $('label-scale').oninput=()=>{design.labelScale=Number($('label-scale').value);change();};
  let textTarget=$('title');for(const id of ['title','subtitle','dedication','marker-label','marker-description','marker-note'])$(id).addEventListener('focus',()=>{textTarget=$(id);});
  document.querySelectorAll('[data-character]').forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=()=>{const input=textTarget;if(input.value.length>=input.maxLength)return;input.setRangeText(b.dataset.character,input.selectionStart,input.selectionEnd,'end');input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();};});
  $('try-maui').onclick=async()=>{if(await loadCity('maui',true,{...design,city:'maui',size:'8x10',theme:'survey',labelScale:.8,gazetteer:false,climate:false,roads:'none',townDetail:'essential',bathymetry:true,terrain:true,coastlines:true})){design.title='Maui';design.subtitle='HAWAIʻI · THE PLACES THAT STAY WITH YOU';design.dedication='';$('story').value='trip';setStory();change();}};
  $('road-weight').oninput = () => { design.roadWeight = Number($('road-weight').value); change(); };
  for (const key of ['legend', 'compass', 'buildings', 'streets', 'districts', 'bathymetry', 'terrain', 'coastlines', 'texture', 'climate', 'gazetteer', 'features']) $(key).onchange = () => { design[key] = $(key).checked; if(key==='climate'&&design.climate)design.gazetteer=false; if(key==='gazetteer'&&design.gazetteer)design.climate=false; change(); };
  $('city').onchange = () => loadCity($('city').value, true);
  $('reset').onclick = () => { design = R.normalize(); pendingPin = false; $('story').value = 'place'; setStory(); $('poster-wrap').classList.remove('pin-mode'); loadCity('miami'); };
  function pan(direction) { const offset = { left: [-.04, 0], right: [.04, 0], up: [0, -.04], down: [0, .04] }[direction]; design.offsetX += offset[0]; design.offsetY += offset[1]; change(); }
  document.querySelectorAll('[data-pan]').forEach(b => b.onclick = () => pan(b.dataset.pan));
  $('poster').onkeydown = e => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); pan(e.key.slice(5).toLowerCase()); } if (e.key === 'Escape') { pendingPin = false; $('poster-wrap').classList.remove('pin-mode'); } };
  let drag = null;
  const poster = $('poster');
  poster.addEventListener('pointerdown', e => {
    if (pendingPin || !mapData || e.button !== 0 || drag) return;
    const p = R.projection(mapData, design), rect = poster.getBoundingClientRect();
    const x=(e.clientX-rect.left)*p.w/rect.width, y=(e.clientY-rect.top)*p.h/rect.height;
    if(x<p.box.x || x>p.box.x+p.box.w || y<p.box.y || y>p.box.y+p.box.h)return;
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, p, rect, offsetX:p.offsetX, offsetY:p.offsetY };
    poster.setPointerCapture(e.pointerId); poster.classList.add('dragging'); e.preventDefault();
  });
  poster.addEventListener('pointermove', e => {
    if(!drag || drag.id!==e.pointerId)return;
    const dx=(e.clientX-drag.x)*drag.p.w/drag.rect.width, dy=(e.clientY-drag.y)*drag.p.h/drag.rect.height;
    const next=R.projection(mapData,{...design,offsetX:drag.offsetX+dx/drag.p.box.w,offsetY:drag.offsetY+dy/drag.p.box.h});
    design.offsetX=next.offsetX;design.offsetY=next.offsetY;
    poster.querySelector('[data-map-content]')?.setAttribute('transform',`translate(${(next.offsetX-drag.offsetX)*next.box.w},${(next.offsetY-drag.offsetY)*next.box.h})`);
  });
  function finishDrag(e) {
    if(!drag || drag.id!==e.pointerId)return;
    drag=null;poster.classList.remove('dragging');if(poster.hasPointerCapture(e.pointerId))poster.releasePointerCapture(e.pointerId);change();
  }
  poster.addEventListener('pointerup',finishDrag);poster.addEventListener('pointercancel',finishDrag);poster.addEventListener('lostpointercapture',finishDrag);
  $('recenter').onclick = () => { design.offsetX = design.offsetY = 0; design.zoom = 1; change(); };
  function view(wall) { $('stage').classList.toggle('wall', wall); $('paper-view').setAttribute('aria-pressed', String(!wall)); $('wall-view').setAttribute('aria-pressed', String(wall)); }
  $('paper-view').onclick = () => view(false); $('wall-view').onclick = () => view(true);
  function setStory() {
    const kind = $('story').value;
    $('story-prompt').textContent = { place: 'The neighborhood that feels like you.', home: 'Start at home. Add your coffee spot, favorite meal and weekend ritual.', trip: 'Start where you stayed. Add the little places that made the trip.' }[kind];
    if (kind !== 'place') { $('details-section').open = true; $('marker-icon').value = kind === 'trip' ? 'stay' : 'home'; $('marker-label').placeholder = kind === 'trip' ? 'Where we stayed' : 'Home sweet home'; }
    $('route-status').textContent = kind === 'trip' ? 'Connect pins in the order you visited them. Move between memories along the streets.' : 'Connect each destination to your first pin. Your everyday world, mapped.';
  }
  $('story').onchange = () => { setStory(); save(); };
  $('try-story').onclick = async () => {
    await loadCity('miami', true); if (!mapData) return;
    design = R.normalize({ ...design, theme: 'arcade', title: 'OUR MIAMI WEEKEND', subtitle: 'THREE DAYS. OUR OWN LITTLE WORLD.', dedication: 'The places we keep coming back to.', markers: [{ pos: [-80.192, 25.771], label: 'Our stay', icon: 'stay' }, { pos: [-80.186, 25.775], label: 'By the water', icon: 'favorite' }, { pos: [-80.194, 25.779], label: 'Coffee stop', icon: 'coffee' }] });
    design.routes = PrintRouting.connect(mapData, design.markers, 'trip').routes; $('story').value = 'trip'; setStory(); change(); $('route-status').textContent = 'Example weekend · 3 illustrative places connected along real streets. Replace these with your own memories.';
  };
  $('cancel-marker-edit').onclick=()=>{editingMarker=null;$('marker-label').value='';$('marker-note').value='';$('marker-description').value='';sync();};
  $('maui-ten').onclick=()=>{
    if(design.city!=='maui')return;
    for(const place of window.MauiMemories){
      const existing=design.markers.find(m=>m.label===place.label);
      if(existing){existing.icon=place.icon;if(!existing.description)existing.description=place.description;if(!existing.note||existing.note===place.shortNote||existing.note===place.previousMemory||existing.note===place.previousNote||existing.note==='Hāna Highway · Pāʻia end')existing.note=place.note;}
      else if(design.markers.length<10)design.markers.push({...place,pos:place.pos.slice()});
    }
    editingMarker=null;pendingPin=false;$('poster-wrap').classList.remove('pin-mode');design.routes=[];change();
    $('marker-hint').textContent='Your ten-place collection. Edit any description to make it your own.';
  };
  $('add-marker').onclick = () => { if (!$('marker-label').value.trim()) { $('marker-label').focus(); $('marker-hint').textContent = 'Give your place a name first.'; return; } if(editingMarker!==null){Object.assign(design.markers[editingMarker],{label:$('marker-label').value.trim(),description:$('marker-description').value.trim(),note:$('marker-note').value.trim(),icon:$('marker-icon').value});editingMarker=null;$('marker-label').value='';$('marker-note').value='';$('marker-description').value='';change();return;} pendingPin = !pendingPin; $('poster-wrap').classList.toggle('pin-mode', pendingPin); $('marker-hint').textContent = pendingPin ? 'Click the map where this memory belongs. Escape cancels.' : 'Name your next place, then click its spot on the map.'; if (pendingPin) $('poster').focus({ preventScroll: false }); };
  $('poster').onclick = e => {
    if (!pendingPin || !mapData || design.markers.length >= 10) return;
    const rect = $('poster').getBoundingClientRect(), p = R.projection(mapData, design), x = (e.clientX - rect.left) / rect.width * p.w, y = (e.clientY - rect.top) / rect.height * p.h;
    if (x < p.box.x || x > p.box.x + p.box.w || y < p.box.y || y > p.box.y + p.box.h) return;
    design.markers.push({ pos: p.unproject([x, y]), label: $('marker-label').value.trim(), description: $('marker-description').value.trim(), note: $('marker-note').value.trim(), icon: $('marker-icon').value }); design.routes = []; pendingPin = false; $('poster-wrap').classList.remove('pin-mode'); $('marker-label').value = ''; $('marker-note').value='';$('marker-description').value=''; $('marker-hint').textContent = 'Place added. Give your next memory a name.'; change();
  };
  $('connect-routes').onclick = () => {
    try { const result = PrintRouting.connect(mapData, design.markers, $('story').value === 'trip' ? 'trip' : 'home'); design.routes = result.routes; design.route = []; change(); $('route-status').textContent = `${result.routes.length} paths · ${(result.meters / 1000).toFixed(1)} km of mapped memories. Illustrative walking connections; not navigation directions.`; error(); }
    catch (e) { error(e.message); }
  };
  function downloadFile(blob, filename) { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
  function download() { if (!mapData) return; downloadFile(new Blob([R.watermark(R.render(mapData, design))], { type: 'image/svg+xml' }), `pathfindr-${design.city}-${design.size}.svg`); }
  $('download').hidden = true; $('review-download').hidden = true;
  $('save-design').onclick = () => downloadFile(new Blob([JSON.stringify({ ...design, story: $('story').value }, null, 2)], { type: 'application/json' }), `pathfindr-${design.city}-design.json`);
  async function jsonFile(input) { const file = input.files?.[0]; if (!file) return; if (file.size > 1000000) throw Error('Choose a JSON file smaller than 1 MB.'); return JSON.parse(await file.text()); }
  $('design-file').onchange = async () => { try { const d = await jsonFile($('design-file')); if (!d) return; if (d.v !== 1 || !['miami', 'paris', 'maui', 'custom'].includes(d.city)) throw Error('Choose a Pathfindr Print Studio design file.'); const imported = R.normalize(d); $('story').value = ['home', 'trip', 'place'].includes(d.story) ? d.story : 'place'; setStory(); await loadCity(imported.city, false, imported); } catch (e) { error(e.message); } finally { $('design-file').value = ''; } };
  $('route-file').onchange = async () => { try { const value = await jsonFile($('route-file')); if (!value) return; const payload = value.payload || value, round = payload.rounds?.[0], city = payload.maps?.[round?.map]?.location; if (!round?.userPath?.length || !city) throw Error('Choose a completed Pathfindr round or run JSON.'); const coords = round.userPath; const target = Object.values(Object.fromEntries(cache)).find(m => coords.every(p => p[0] >= m.bounds[0] && p[0] <= m.bounds[2] && p[1] >= m.bounds[1] && p[1] <= m.bounds[3])); if (!target) throw Error('This route is outside the currently loaded city collection. Open its city in the studio first.'); const loaded=await loadCity(target.id, target.id !== design.city || target.id === 'custom', target.id === 'custom' ? {...design,city:'custom',location:target.location} : design); if(!loaded)return; design.route = coords; design.routes = []; change(); error(); } catch (e) { error(e.message); } finally { $('route-file').value = ''; } };
  $('remove-route').onclick = () => { design.route = []; design.routes = []; change(); };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => $(b.dataset.close).close());
  $('open-help').onclick = () => $('help-dialog').showModal();
  const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n / 100);
  async function api(action, body = {}) { const response = await fetch(`/api/prints?action=${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const type = response.headers.get('content-type') || ''; if (!type.includes('application/json')) throw Error('Print ordering opens soon. Your design is ready to save or download.'); const result = await response.json(); if (!response.ok) throw Error(result.error || 'We could not reach the print service. Please try again.'); return result; }
  function checkoutState() { $('checkout').disabled = !quoteReady || !$('proof-approved').checked || checkoutBusy; }
  async function quote() {
    const id = ++quoteId; quoteReady = false; checkoutState(); $('quote').textContent = 'Checking print availability…'; $('checkout-error').hidden = true;
    try { const result = await api('quote', { city: design.city, size: design.size, country: $('country').value, edition: design.legend&&design.memoryLayout?'atlas':'map' }); if (id !== quoteId) return; $('quote').innerHTML = `<strong>${money(result.total)}</strong><br>Art print ${money(result.item)} + delivery ${money(result.shipping)}<br><span>Tax calculated at checkout.${result.sandbox ? ' Test checkout — no physical print will be produced.' : ''}</span>`; quoteReady = true; }
    catch (e) { if (id === quoteId) $('quote').textContent = e.message; } finally { if (id === quoteId) checkoutState(); }
  }
  $('review-print').onclick = () => { draw(); $('review-art').innerHTML = R.watermark(R.render(mapData, design)).replaceAll('map-area', 'review-map-area'); $('review-name').textContent = design.title || mapData.name; $('review-spec').textContent = `${R.sizes[design.size].label} · ${R.themes[design.theme].name} · Unframed art print`; $('proof-approved').checked = false; $('review-dialog').showModal(); quote(); };
  $('country').onchange = quote; $('proof-approved').onchange = checkoutState;
  $('checkout').onclick = async () => {
    if (!quoteReady || !$('proof-approved').checked || checkoutBusy) return; checkoutBusy = true; checkoutState(); $('checkout').textContent = 'Preparing your artwork…';
    try { const requestId = crypto.randomUUID(), result = await api('checkout', { design, country: $('country').value, requestId, proofApproved: true }); localStorage.setItem('pathfindr-print-order', JSON.stringify({ id: result.orderId, token: result.token })); location.assign(result.url); }
    catch (e) { $('checkout-error').textContent = e.message; $('checkout-error').hidden = false; checkoutBusy = false; $('checkout').textContent = 'Continue to checkout ↗'; checkoutState(); }
  };
  async function orderStatus() { try { const order = JSON.parse(localStorage.getItem('pathfindr-print-order')); if (!order) throw Error('Open this order on the device where you checked out. Your payment receipt is in your email.'); const result = await api('status', order); $('order-status').textContent = result.message; } catch (e) { $('order-status').textContent = e.message; } }
  $('refresh-order').onclick = orderStatus;
  if (new URLSearchParams(location.search).has('order')) { $('order-dialog').showModal(); orderStatus(); }
  $('story').value = savedStory; setStory(); loadCity(design.city);
})();
