/* Prepared destinations: metadata is immediate; one exact map bundle loads on demand. */
(() => {
 'use strict';
 const entries=window.PathfindrPreparedRelease.entries,allEntries=[...entries,...(window.PathfindrPreparedRelease.legacyEntries||[])];
 const packKey=e=>e.placeId+'@'+e.version;
 const locationFor=e=>({...e.location,name:e.name,packId:packKey(e),mapVersion:e.version,preparedSlug:e.slug});
 const find=city=>city?.packId?allEntries.find(e=>packKey(e)===city.packId):entries.find(e=>e.slug===city?.preparedSlug||e.name===city?.name);
 let lastSlug=null,selection=0;
 function pick(mode){
  let choices=entries.filter(e=>mode!=='us'||e.countryCode==='US');
  const fresh=choices.filter(e=>e.slug!==lastSlug);if(fresh.length)choices=fresh;
  const e=choices[Math.floor(Math.random()*choices.length)];lastSlug=e.slug;return locationFor(e);
 }
 async function prepare(city){
  const e=find(city);if(!e)throw Error('This place is still being prepared. Choose one of the available destinations.');
  const p=await PathfindrPreparedMaps.load(window.PathfindrPreparedRelease.manifest,e.placeId,e.version,{review:window.PathfindrPreparedRelease.reviewOnly===true});
  Object.assign(city,p.location,{name:e.name,preparedSlug:e.slug});return p;
 }
 async function resolve(city){await prepare(city);return city;}
 // Camera margins must accommodate the HUD/recap without constraining fitBounds zoom.
 function cameraBounds(b){const dx=(b[2]-b[0])*.5,dy=(b[3]-b[1])*.5;return [[b[0]-dx,b[1]-dy],[b[2]+dx,b[3]+dy]];}
 function frame(city){const e=find(city);if(e&&GameState.map){if(!e.contextRadiusMeters)GameState.map.setMaxBounds(cameraBounds(e.bounds));PathfindrPreparedCamera.bind(GameState.map,e.contextRadiusMeters?{center:[e.location.lng,e.location.lat],radiusMeters:e.contextRadiusMeters}:null);}}
 async function hydrate(maps){for(const m of maps){if(!m.packId||window.PathfindrCityPacks?.[m.packId])continue;const e=allEntries.find(e=>packKey(e)===m.packId);if(!e)throw Error('This saved map version is unavailable.');await prepare(locationFor(e));}}
 const reserves={async take(mode){const city=pick(mode),scene=await prepare(city);return {city,data:scene.roads,scene};},warm(){},state:()=>({})};
 async function select(mode,mapVersion){
  const token=++selection;const entry=allEntries.find(e=>e.slug===mode&&(!mapVersion||e.version===mapVersion));
  if(!entry&&!['us','global'].includes(mode)){showLocationSelector();return;}
  const city=entry?locationFor(entry):pick(mode);if(entry)lastSlug=entry.slug;
  const version=++lobbySelectionVersion;
  GameState.locationMode=entry?'us':mode;
  GameState.roadLoadRequestId=(GameState.roadLoadRequestId||0)+1;


  document.getElementById('loading-text').textContent='Loading map…';
  document.getElementById('loading-city').textContent=city.name;
  try{
   const [p]=await Promise.all([prepare(city),window.PathfindrDestinationGlobe?.depart(city)]);
   if(token!==selection||version!==lobbySelectionVersion)return;
   if(!p.contextRoads)GameState.map.setMaxBounds(cameraBounds(p.bounds));PathfindrPreparedCamera.bind(GameState.map,p.contextRoads);
   hideLocationSelector();document.getElementById('loading-overlay').classList.remove('hidden');
   if(GameState.gameMode==='visualizer')await startVisualizerMode(city);else startGameWithLocation(city,p.roads);
  }catch(error){
   if(token!==selection||version!==lobbySelectionVersion)return;
   hideLoading();showLocationSelector();document.querySelector('.location-subtitle').textContent='Map download failed. Choose a destination to retry.';
  }
 }
 function installPicker(){
  const root=document.querySelector('.location-options');if(!root)return;
  root.closest('.location-select').classList.add('prepared-location-select');document.body.classList.add('prepared-map-catalog');
  root.replaceChildren();
  for(const e of [...entries,{slug:'us',name:'Random U.S. destination',description:'Choose from ready maps'},{slug:'global',name:'Random destination',description:'Choose from all ready maps'}]){
   const button=document.createElement('button');button.className='location-option';button.dataset.mode=e.slug;
   const title=document.createElement('span');title.className='option-label';title.textContent=e.name.split(' · ')[0];
   const description=document.createElement('span');description.className='option-desc';description.textContent=e.description||e.name.split(' · ').slice(1).join(' · ');
   button.append(title,description);button.addEventListener('click',()=>select(e.slug));root.append(button);
  }
  document.querySelector('.location-subtitle').textContent='Ready-to-play maps. More destinations are being prepared.';
 }
 window.PathfindrPreparedCatalog={pick,prepare,resolve,frame,hydrate,reserves,select,find,entries,search:query=>entries.filter(e=>e.name.toLowerCase().includes(query.toLowerCase())).map(e=>({...locationFor(e),country:e.country}))};
 window.render_game_to_text=()=>JSON.stringify({phase:GameController.phase,city:GameState.currentCity?.name,packId:GameState.currentCity?.packId,canDraw:GameState.canDraw,nodes:GameState.nodes?.size,start:GameState.startNode,end:GameState.endNode,round:GameState.currentRound,coordinateSystem:'WGS84 longitude/latitude; screen origin at top left'});
 // Install after the game's original listeners; replacing the buttons avoids duplicate actions.
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installPicker);else installPicker();
})();
