/* One owner for route framing; stale round/recap transitions cannot fight each other. */
(() => {
 let generation=0,activeMap=null,busy=false,completedAt=0;
 const stop=()=>{generation++;busy=false;activeMap?.stop();};
 async function frame({map,points,padding,duration=550,valid=()=>true}){
  const usable=points.filter(p=>p&&Number.isFinite(p.lng)&&Number.isFinite(p.lat));if(!usable.length)return;
  const token=++generation;activeMap=map;map.stop();map.setPadding({top:0,bottom:0,left:0,right:0});
  const bounds=[[Math.min(...usable.map(p=>p.lng)),Math.min(...usable.map(p=>p.lat))],[Math.max(...usable.map(p=>p.lng)),Math.max(...usable.map(p=>p.lat))]];
  const target=map.cameraForBounds(bounds,{padding,bearing:map.getBearing(),maxZoom:16});if(!target)return;busy=true;
  const start=map.getCenter(),zoom=map.getZoom(),pitch=map.getPitch();let interrupted=false;
  const interrupt=e=>{if(e.originalEvent)interrupted=true;};const touch=()=>{interrupted=true;};map.getCanvasContainer().addEventListener('pointerdown',touch,{capture:true,once:true});for(const name of ['dragstart','zoomstart','rotatestart','pitchstart'])map.on(name,interrupt);
  const alive=()=>token===generation&&!interrupted&&valid();
  const draw=t=>{const k=t*t*(3-2*t);map.jumpTo({center:[start.lng+(target.center.lng-start.lng)*k,start.lat+(target.center.lat-start.lat)*k],zoom:zoom+(target.zoom-zoom)*k,pitch:pitch*(1-k),padding:{top:0,bottom:0,left:0,right:0}});};
  try{if(PathfindrMotion.reduced()||!duration){if(alive())draw(1);}else await PathfindrMotion.animate(duration,draw,alive);if(alive()){draw(1);window.PathfindrPreparedCamera?.constrain();completedAt=performance.now();}}
  finally{if(token===generation)busy=false;map.getCanvasContainer().removeEventListener('pointerdown',touch,true);for(const name of ['dragstart','zoomstart','rotatestart','pitchstart'])map.off(name,interrupt);}
 }
 window.PathfindrRouteCamera={frame,stop,get active(){return busy;},get completedAt(){return completedAt;}};
})();
