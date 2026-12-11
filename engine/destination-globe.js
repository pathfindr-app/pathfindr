/* Destination globe: one small, lazy WebGL scene, asleep during street-level play. */
(() => {
 let shell,viewport,pinsLayer,selector,travelRoot,home,renderer,scene,camera,earth,THREE,bootPromise,raf=0,last=0,active=false,travel=false,flight=null,lat=24,lng=-38,distance=3.4,lastInteraction=0,suppressPinClickUntil=0;
 const pins=[],entries=()=>window.PathfindrPreparedCatalog?.entries||[],reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const rad=Math.PI/180;
 const position=(lng,lat,r=1.014)=>new THREE.Vector3(Math.cos(lat*rad)*Math.sin(lng*rad)*r,Math.sin(lat*rad)*r,Math.cos(lat*rad)*Math.cos(lng*rad)*r);
 const quaternion=(lng,lat)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(lat*rad,-lng*rad,0,'XYZ'));
 function focus(e){lat=e.location.lat;lng=e.location.lng;lastInteraction=performance.now();distance=3.4;}
 function visible(){return !!selector&&!!viewport&&!document.hidden&&((!selector.classList.contains('hidden')&&viewport.parentElement===home)||(travelRoot&&!travelRoot.classList.contains('hidden')&&viewport.parentElement!==home));}
 function sync(){if(!shell)return;if(travelRoot?.classList.contains('hidden')&&viewport.parentElement!==home){home.append(viewport);travel=false;}active=visible();if(active){void boot().then(()=>{resize();if(!raf)raf=requestAnimationFrame(tick);}).catch(()=>{shell.dataset.unavailable='true';});}else{cancelAnimationFrame(raf);raf=0;last=0;if(flight){const done=flight.done;flight=null;done();}}}
 function resize(){if(!renderer)return;const w=viewport.clientWidth,h=Math.max(1,viewport.clientHeight-(travel?0:44));if(!w||!h)return;const canvas=renderer.domElement;if(canvas.width!==Math.round(w*renderer.getPixelRatio())||canvas.height!==Math.round(h*renderer.getPixelRatio())){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}}
 function projectPins(){
  const w=viewport.clientWidth,h=Math.max(1,viewport.clientHeight-(travel?0:44)),clusters=[];
  for(const pin of pins){const v=pin.vector.clone().applyQuaternion(earth.quaternion),screen=v.clone().project(camera);pin.button.hidden=true;if(!(v.z>1/camera.position.z+.04&&Math.abs(screen.x)<.9&&Math.abs(screen.y)<.88))continue;const x=(screen.x+1)*w/2,y=(1-screen.y)*h/2,near=clusters.find(c=>Math.hypot(c.x-x,c.y-y)<52);if(near){near.entries.push(...pin.entries);continue;}clusters.push({pin,x,y,entries:pin.entries.slice()});}
  for(const c of clusters){const {pin,x,y,entries}=c,b=pin.button,name=entries.length>1?`${entries.length} destinations`:entries[0].name.split(' · ')[0],label=b.querySelector('span');b._visibleEntries=entries;b.hidden=false;b.style.transform=`translate3d(${x-22}px,${y-22}px,0)`;if(label.textContent!==name){label.textContent=name;b.setAttribute('aria-label',entries.length>1?`${entries.length} destinations: ${entries.slice(0,3).map(e=>e.name).join(', ')}`:name);}const flip=x+13+name.length*8>w-8;label.style.left=flip?'auto':'35px';label.style.right=flip?'35px':'auto';}
 }
 function tick(now){raf=0;if(!renderer||!earth||!visible()){last=0;return;}const dt=Math.min(.05,(now-(last||now))/1000);last=now;resize();if(flight){const t=Math.min(1,(now-flight.start)/flight.duration),k=t*t*(3-2*t);earth.quaternion.slerpQuaternions(flight.from,flight.to,k);const arc=Math.sin(Math.PI*t);camera.position.z=flight.fromDistance+(flight.toDistance-flight.fromDistance)*k+arc*flight.lift;camera.lookAt(0,0,0);if(t===1){const done=flight.done;flight=null;done();}}else{if(!reduced()&&now-lastInteraction>5000&&!travel)lng+=dt*1.5;earth.quaternion.slerp(quaternion(lng,lat),1-Math.exp(-dt*9));camera.position.z+=(distance-camera.position.z)*(1-Math.exp(-dt*9));camera.lookAt(0,0,0);}projectPins();renderer.render(scene,camera);if(!reduced()||flight||now-lastInteraction<1200)raf=requestAnimationFrame(tick);}
 function wake(){lastInteraction=performance.now();if(!renderer||!earth)return;if(!raf&&visible())raf=requestAnimationFrame(tick);}
 async function boot(){if(bootPromise)return bootPromise;bootPromise=(async()=>{THREE=await import('three');const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5000);const response=await fetch('/data/globe-countries-110m.json',{signal:controller.signal}).finally(()=>clearTimeout(timeout));if(!response.ok)throw Error('Globe geography unavailable');const topology=await response.json();renderer=new THREE.WebGLRenderer({alpha:true,antialias:false,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));renderer.setClearColor(0x000000,0);renderer.domElement.setAttribute('aria-label','Drag to rotate the globe. Pinch or use zoom controls. Choose a marked destination.');renderer.domElement.setAttribute('role','img');viewport.prepend(renderer.domElement);scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(40,1,.1,20);camera.position.z=distance;earth=new THREE.Group();earth.quaternion.copy(quaternion(lng,lat));scene.add(earth);
 const sphere=new THREE.Mesh(new THREE.SphereGeometry(1,64,40),new THREE.ShaderMaterial({vertexShader:'varying vec3 n;varying vec3 v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'precision highp float;varying vec3 n;varying vec3 v;void main(){float rim=pow(1.-max(0.,dot(n,v)),3.);float light=max(0.,dot(n,normalize(vec3(-.5,.7,1.))));gl_FragColor=vec4(vec3(.014,.025,.065)+vec3(.015,.035,.055)*light+vec3(.04,.35,.43)*rim,1.);}'}));earth.add(sphere);
 const grid=[];function line(a,b){grid.push(...a.toArray(),...b.toArray());}for(let y=-75;y<=75;y+=15)for(let x=-180;x<180;x+=3)line(position(x,y,1.002),position(x+3,y,1.002));for(let x=-180;x<180;x+=15)for(let y=-90;y<90;y+=3)line(position(x,y,1.002),position(x,y+3,1.002));const gridGeometry=new THREE.BufferGeometry();gridGeometry.setAttribute('position',new THREE.Float32BufferAttribute(grid,3));earth.add(new THREE.LineSegments(gridGeometry,new THREE.LineBasicMaterial({color:0x56a9c6,transparent:true,opacity:.19})));
 const coast=[],{scale,translate}=topology.transform;for(const arc of topology.arcs){let x=0,y=0,previous=null;for(const delta of arc){x+=delta[0];y+=delta[1];const p=position(x*scale[0]+translate[0],y*scale[1]+translate[1],1.006);if(previous){const steps=Math.max(1,Math.ceil(previous.angleTo(p)/(.035)));for(let i=0;i<steps;i++){const a=previous.clone().lerp(p,i/steps).normalize().multiplyScalar(1.006),b=previous.clone().lerp(p,(i+1)/steps).normalize().multiplyScalar(1.006);coast.push(...a.toArray(),...b.toArray());}}previous=p;}}const coastGeometry=new THREE.BufferGeometry();coastGeometry.setAttribute('position',new THREE.Float32BufferAttribute(coast,3));earth.add(new THREE.LineSegments(coastGeometry,new THREE.LineBasicMaterial({color:0x7ce6eb,transparent:true,opacity:.8})));
 // The borough destinations share one regional pin at this small globe scale.
 const groups=[];for(const e of entries()){const group=groups.find(g=>Math.abs(g.location.lat-e.location.lat)<.2&&Math.abs(g.location.lng-e.location.lng)<.2);if(group)group.entries.push(e);else groups.push({location:e.location,entries:[e]});}for(const group of groups){const button=document.createElement('button');button.type='button';button.className='globe-pin';const name=group.entries.length>1?`${group.entries.length} destinations`:group.entries[0].name.split(' · ')[0];button.innerHTML='<i></i><span></span>';button.querySelector('span').textContent=name;button.setAttribute('aria-label',group.entries.map(e=>e.name).join(', '));button.onclick=e=>{e.stopPropagation();if(travel||performance.now()<suppressPinClickUntil)return;const shown=button._visibleEntries||group.entries;if(shown.length===1)void PathfindrPreparedCatalog.select(shown[0].slug);else{focus(shown[0]);shell.querySelector('input').value=shown.every(e=>['manhattan','queens','brooklyn'].includes(e.slug))?'New York':'';filter(shown.map(e=>e.slug));wake();}};pinsLayer.append(button);pins.push({vector:position(group.location.lng,group.location.lat),button,entries:group.entries});}
 const pointers=new Map();let gesture=null;const canvas=renderer.domElement;canvas.style.touchAction='none';viewport.style.touchAction='none';viewport.addEventListener('pointerdown',e=>{if(travel||flight||e.target.closest('.globe-controls'))return;e.target.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});gesture={lng,lat,distance,points:[...pointers.values()]};wake();});viewport.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||travel||flight)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const points=[...pointers.values()];if(points.length===2||Math.hypot(points[0].x-gesture.points[0].x,points[0].y-gesture.points[0].y)>5)suppressPinClickUntil=performance.now()+400;if(points.length===2&&gesture.points.length===2){const span=a=>Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);distance=Math.max(1.6,Math.min(5,gesture.distance*span(gesture.points)/Math.max(1,span(points))));}else if(points.length===1&&gesture.points.length===1){lng=gesture.lng-(points[0].x-gesture.points[0].x)*.35;lat=Math.max(-75,Math.min(75,gesture.lat+(points[0].y-gesture.points[0].y)*.3));}wake();});const end=e=>{pointers.delete(e.pointerId);gesture={lng,lat,distance,points:[...pointers.values()]};};viewport.addEventListener('pointerup',end);viewport.addEventListener('pointercancel',end);canvas.addEventListener('wheel',e=>{e.preventDefault();if(travel||flight)return;distance=Math.max(1.6,Math.min(5,distance+e.deltaY*.002));wake();},{passive:false});resize();})();return bootPromise;}
 function filter(slugs=null){const query=shell.querySelector('input').value.trim().toLowerCase();let count=0;for(const e of entries()){const button=shell.querySelector(`[data-mode="${e.slug}"]`),shown=slugs?slugs.includes(e.slug):`${e.name} ${e.country} ${['manhattan','queens','brooklyn'].includes(e.slug)?'New York NYC':''}`.toLowerCase().includes(query);button.hidden=!shown;if(shown)count++;}shell.querySelector('.globe-empty').hidden=count>0||query.length>=2;return count;}
 function closePicker(){if(!selector||selector.classList.contains('hidden'))return;selector.classList.add('hidden');if(window.GameController?.phase==='menu'||!window.GameState?.currentCity)window.showModeSelector?.();}
 async function selectCustomPlace(place){
  const target={id:place.id||`osm:${place.lat}:${place.lng}`,name:place.name,lat:Number(place.lat),lng:Number(place.lng),custom:true};
  try{await window.PathfindrDestinationGlobe?.depart?.({lat:target.lat,lng:target.lng});}catch{}
  selector?.classList.add('hidden');
  await window.navigateToCity?.(target);
 }
 async function fly(to,{from=null,duration=1000}={}){try{await boot();if(!visible())return;flight?.done();const fromQ=from?quaternion(from.lng,from.lat):earth.quaternion.clone();if(from){earth.quaternion.copy(fromQ);camera.position.z=1.9;}lat=to.lat;lng=to.lng;distance=1.75;await new Promise(resolve=>{flight={from:fromQ,to:quaternion(lng,lat),fromDistance:camera.position.z,toDistance:distance,lift:from?2:1.1,start:performance.now(),duration:reduced()?1:duration,done:resolve};wake();});}catch{ /* Search/list remains usable if WebGL or geography is unavailable. */ }}
 function mount(){selector=document.getElementById('location-selector');shell=selector?.querySelector('.location-select');if(!shell)return;home=document.createElement('div');home.className='globe-home';viewport=document.createElement('div');viewport.className='destination-globe';pinsLayer=document.createElement('div');pinsLayer.className='globe-pins';viewport.append(pinsLayer);home.append(viewport);shell.classList.add('globe-picker');shell.querySelector('h2').textContent='Choose your destination';const subtitle=shell.querySelector('.location-subtitle');subtitle.textContent=`${entries().length} prepared maps · or search any place on Earth`;
 const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.className='globe-close-btn';closeBtn.setAttribute('aria-label','Back to lobby');closeBtn.textContent='← Back';closeBtn.onclick=closePicker;shell.append(closeBtn);
 selector.addEventListener('click',e=>{if(e.target===selector)closePicker();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selector&&!selector.classList.contains('hidden')){e.preventDefault();closePicker();}});
 const search=document.createElement('label');search.className='globe-search';search.innerHTML='<span>Search anywhere on Earth</span><input type="search" placeholder="City, town, or address (e.g. Winchester, VA)" autocomplete="off" />';
 const customBox=document.createElement('div');customBox.className='globe-custom-box';customBox.hidden=true;
 let customTimer=null,customReqId=0;
 const renderCustomMatches=(q,places)=>{
  customBox.replaceChildren();
  const kicker=document.createElement('span');kicker.className='globe-custom-kicker';kicker.textContent='Live OpenStreetMap · Anywhere on Earth';customBox.append(kicker);
  if(places.length){
   for(const p of places.slice(0,4)){
    const b=document.createElement('button');b.type='button';b.className='globe-custom-btn';
    const nm=document.createElement('span');nm.textContent=p.name;
    const badge=document.createElement('span');badge.className='globe-custom-badge';badge.textContent='Load OSM';
    b.append(nm,badge);
    b.onclick=()=>void selectCustomPlace(p);
    customBox.append(b);
   }
  }else{
   const st=document.createElement('p');st.className='globe-custom-status';st.textContent=`No OpenStreetMap matches for "${q}". Try adding a state or country.`;customBox.append(st);
  }
  customBox.hidden=false;
 };
 const hasPro=()=>((typeof PathfindrConfig!=='undefined'&&!!PathfindrConfig.isAdFree?.())||!!window.PathfindrConfig?.isAdFree?.()||!!window.checkPremiumAccess?.());
 const runCustomLookup=async(q,explicit=false)=>{
  const id=++customReqId;
  if(!window.PathfindrPlaceAccess)return;
  if(!hasPro()){
   customBox.replaceChildren();
   const b=document.createElement('button');b.type='button';b.className='globe-custom-btn';
   b.innerHTML=`<span>Search "${q.replace(/[&<>"']/g,'')}" anywhere on Earth</span><span class="globe-custom-badge">Pro · $2</span>`;
   b.onclick=()=>window.showPremiumRequired?.('Custom locations');
   customBox.append(b);customBox.hidden=false;
   if(explicit)window.showPremiumRequired?.('Custom locations');
   return;
  }
  customBox.replaceChildren();
  const st=document.createElement('p');st.className='globe-custom-status';st.textContent=`Searching OpenStreetMap for "${q}"…`;
  customBox.append(st);customBox.hidden=false;
  let lookupErr=null;
  const places=await window.PathfindrPlaceAccess.customSearch(q,{silent:true,onError:e=>{lookupErr=e;}});
  if(id!==customReqId)return;
  if(lookupErr){
   customBox.replaceChildren();
   const errEl=document.createElement('p');errEl.className='globe-custom-status';errEl.textContent=lookupErr.message||'OpenStreetMap search failed. Try again.';
   customBox.append(errEl);customBox.hidden=false;
   return;
  }
  if(places.length){focus({location:{lat:places[0].lat,lng:places[0].lng}});wake();}
  renderCustomMatches(q,places);
 };
 const inputEl=search.querySelector('input');
 inputEl.oninput=()=>{
  if(customTimer){clearTimeout(customTimer);customTimer=null;}
  customReqId++;
  const q=inputEl.value.trim();
  const count=filter();
  const first=entries().find(e=>!shell.querySelector(`[data-mode="${e.slug}"]`).hidden);
  if(first){focus(first);wake();}
  if(q.length<2){customBox.hidden=true;customBox.replaceChildren();return;}
  const inCustomMode=['explorer','visualizer'].includes(window.GameState?.gameMode);
  if(count===0||inCustomMode){
   const pro=hasPro();
   customBox.replaceChildren();
   const trigger=document.createElement('button');trigger.type='button';trigger.className='globe-custom-btn';
   trigger.innerHTML=`<span>Search "${q.replace(/[&<>"']/g,'')}" anywhere on Earth</span><span class="globe-custom-badge">${pro?'Live OSM ↗':'Pro · $2'}</span>`;
   trigger.onclick=()=>void runCustomLookup(q,true);
   customBox.append(trigger);customBox.hidden=false;
   if(pro){
    customTimer=setTimeout(()=>void runCustomLookup(q,false),350);
   }
  }else{
   customBox.hidden=true;
  }
 };
 inputEl.addEventListener('keydown',e=>{if(e.key==='Enter'){const q=inputEl.value.trim();if(q.length>=2&&filter()===0){e.preventDefault();void runCustomLookup(q,true);}}});
 const list=shell.querySelector('.location-options'),random=document.createElement('div');random.className='globe-random';for(const mode of ['global','us']){const button=list.querySelector(`[data-mode="${mode}"]`);button.querySelector('.option-label').textContent=mode==='global'?'Random destination':'Random U.S.';button.querySelector('.option-desc').remove();random.append(button);}const controls=document.createElement('div');controls.className='globe-controls';for(const [label,text,delta]of [['Zoom in','+',-.45],['Zoom out','−',.45]]){const b=document.createElement('button');b.type='button';b.textContent=text;b.setAttribute('aria-label',label);b.onclick=()=>{distance=Math.max(1.6,Math.min(5,distance+delta));wake();};controls.append(b);}viewport.append(controls);const hint=document.createElement('span');hint.className='globe-gesture';hint.textContent='Drag to rotate · Pinch to zoom';viewport.append(hint);const empty=document.createElement('p');empty.className='globe-empty';empty.hidden=true;empty.textContent='No prepared destination matches.';
 const favsBox=document.createElement('div');favsBox.className='globe-favs-box';favsBox.hidden=true;
 const renderFavs=()=>{
  const favs=window.PathfindrFavorites?.list?.()||[];
  favsBox.replaceChildren();
  if(!favs.length){favsBox.hidden=true;return;}
  favsBox.hidden=false;
  const k=document.createElement('span');k.className='globe-custom-kicker';k.style.color='#ffd37a';k.textContent=`★ Favorites (${favs.length})`;
  const row=document.createElement('div');row.className='globe-favs-row';
  for(const item of favs.slice(0,8)){
   const chip=document.createElement('div');chip.className='globe-fav-chip';
   const lbl=document.createElement('span');lbl.textContent=item.name;lbl.onclick=()=>void window.PathfindrFavorites.jumpTo(item);
   const rm=document.createElement('button');rm.type='button';rm.className='globe-fav-rm';rm.textContent='×';rm.setAttribute('aria-label','Remove favorite');rm.onclick=e=>{e.stopPropagation();window.PathfindrFavorites.remove(item.key);};
   chip.append(lbl,rm);row.append(chip);
  }
  favsBox.append(k,row);
 };
 renderFavs();
 window.addEventListener('pathfindr:favoriteschange',renderFavs);
 shell.append(home,favsBox,search,customBox,random,list,empty);travelRoot=document.getElementById('city-transition');new MutationObserver(()=>{sync();if(!selector.classList.contains('hidden')){renderFavs();subtitle.textContent=['explorer','visualizer'].includes(window.GameState?.gameMode)?`${entries().length} instant maps · or search any place on Earth`:`${entries().length} prepared maps`;}}).observe(selector,{attributes:true,attributeFilter:['class']});new MutationObserver(sync).observe(travelRoot,{attributes:true,attributeFilter:['class']});new ResizeObserver(()=>{resize();wake();}).observe(viewport);document.addEventListener('visibilitychange',sync);sync();}
 window.PathfindrDestinationGlobe={depart:async city=>{shell?.classList.add('globe-departing');try{await fly(city);}finally{shell?.classList.remove('globe-departing');}},async travel(from,to){if(!shell)return;const holder=travelRoot.querySelector('.globe-travel-holder')||document.createElement('div');holder.className='globe-travel-holder';if(!holder.isConnected)travelRoot.prepend(holder);holder.append(viewport);travel=true;sync();await fly(to,{from,duration:1500});},state:()=>({ready:!!renderer,active:visible(),travel,longitude:lng,latitude:lat,distance,flight:!!flight,pins:pins.length})};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
