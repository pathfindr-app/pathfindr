/* Constrain real viewport corners; native bounds are only a generous outer fallback. */
(() => {
 let active=null,busy=false,boundMap=null;
 function constrain(){if(busy||!active||!boundMap)return;const m=boundMap,lat=active.center[1],sx=111320*Math.cos(lat*Math.PI/180),sy=111320,isViz=window.GameState?.gameMode==='visualizer',limit=isViz?active.radiusMeters*1.25:active.radiusMeters-600,w=m.getContainer().clientWidth,h=m.getContainer().clientHeight;let c=m.getCenter(),dx=(c.lng-active.center[0])*sx,dy=(c.lat-lat)*sy,centerDistance=Math.hypot(dx,dy);busy=true;try{
  const maxCenter=active.radiusMeters*(isViz?.55:.45);if(centerDistance>maxCenter){const k=maxCenter/centerDistance;m.jumpTo({center:[active.center[0]+dx*k/sx,lat+dy*k/sy]});c=m.getCenter();centerDistance=maxCenter;}
  if(isViz)return;
  let farthest=0,offset=0;for(const p of [[0,0],[w,0],[w,h],[0,h]]){const q=m.unproject(p);farthest=Math.max(farthest,Math.hypot((q.lng-active.center[0])*sx,(q.lat-lat)*sy));offset=Math.max(offset,Math.hypot((q.lng-c.lng)*sx,(q.lat-c.lat)*sy));}if(farthest<=limit)return;const delta=Math.max(.05,Math.log2(offset/Math.max(500,limit-centerDistance)));m.jumpTo({zoom:Math.min(m.getMaxZoom(),m.getZoom()+delta+.03)});
 }finally{busy=false;}}
 window.PathfindrPreparedCamera={bind(map,context){if(boundMap!==map){boundMap?.off('move',constrain);boundMap?.off('resize',constrain);boundMap=map;map.on('move',constrain);map.on('resize',constrain);}active=context||null;if(active){const [lng,lat]=active.center,dy=active.radiusMeters*.85/111320,dx=dy/Math.cos(lat*Math.PI/180);busy=true;try{map.setMaxBounds([[lng-dx,lat-dy],[lng+dx,lat+dy]]);}finally{busy=false;}}constrain();},constrain};
})();
