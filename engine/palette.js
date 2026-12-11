/* Stable color object: live consumers recolor existing resources, never restart a round. */
(() => {
 const choices=Object.freeze(['Neon','Lagoon','Orchid','Cosmic','Candy','Arcade'].map(name=>Object.freeze({id:name.toLowerCase(),name})));
 const names=['bg','panel','button','border','text','muted','pink','cyan','map-ground','map-water','map-park','map-forest','map-building','map-roads','map-player','map-optimal'];
 const colors={};let current='';
 function apply(id,{persist=true}={}){
  if(!choices.some(c=>c.id===id))return false;
  if(id===current)return false;
  document.documentElement.dataset.palette=id;
  const style=getComputedStyle(document.documentElement);
  for(const name of names)colors[name]=style.getPropertyValue(`--pf-${name}`).trim();
  current=id;
  if(persist){try{localStorage.setItem('pathfindr_palette',id);}catch{}const url=new URL(location.href);url.searchParams.set('palette',id);history.replaceState(null,'',url);}
  window.dispatchEvent(new CustomEvent('pathfindr:palettechange',{detail:{id,name:choices.find(c=>c.id===id).name}}));
  return true;
 }
 window.PathfindrPalette=Object.freeze({colors,choices,apply,get current(){return current;},rgb(name){const value=Number.parseInt(colors[name].slice(1),16);return {r:(value>>16)&255,g:(value>>8)&255,b:value&255};}});
 apply(document.documentElement.dataset.palette||'cosmic',{persist:false});
})();
