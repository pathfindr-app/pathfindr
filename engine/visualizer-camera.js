/* The selected route frame stays fixed; orbit is an explicit viewing control. */
(() => {
 let shot=null,enabled=false,paused=false,clock=0;
 const gestures=['dragstart','zoomstart','rotatestart','pitchstart','wheel'];
 function sync(){const b=document.getElementById('camera-motion-btn');if(b){b.textContent=paused?'Resume camera':enabled?'Hold camera':'Orbit camera';b.setAttribute('aria-pressed',String(enabled&&!paused));}}
 function stop(){if(shot)for(const e of gestures)shot.map.off(e,interrupt);shot=null;}
 function interrupt(e){if(e.originalEvent){paused=true;sync();}}
 function follow(map,path,explored,nodes){const points=[nodes.get(path[0]),nodes.get(path.at(-1))].filter(Boolean);if(!points.length)return;const key=points.map(p=>`${p.lng},${p.lat}`).sort().join('|');if(shot?.map===map&&shot.key===key)return;stop();shot={map,key,points,zoom:map.getZoom()};for(const e of gestures)map.on(e,interrupt);sync();}
 function tick(delta,viz){if(!shot||!enabled||paused||document.hidden||document.getElementById('mobile-options-sheet')?.open||PathfindrMotion.reduced())return;const dt=Math.max(0,Math.min(64,delta));clock+=dt;shot.map.jumpTo({bearing:shot.map.getBearing()+dt*.0005});}
 window.PathfindrVisualizerCamera={follow,tick,stop,startSession(){stop();enabled=false;paused=false;clock=0;sync();},hold(){if(shot){paused=true;sync();}},toggle(){if(paused){paused=false;enabled=true;}else enabled=!enabled;sync();},state:()=>({active:!!shot,enabled,paused,framing:false,clock,targetZoom:shot?.zoom??null})};
})();
