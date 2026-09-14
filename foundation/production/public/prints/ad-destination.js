/* Only catalog options can arrive through an ad link. Personal content stays local. */
(function(root){
 'use strict';
 function selection(search,renderer){
  const p=new URLSearchParams(search),out={};
  for(const [query,field,values] of [
   ['theme','theme',Object.keys(renderer.themes)],['size','size',Object.keys(renderer.sizes)],
   ['format','deliveryFormat',['digital','print','framed','canvas']],['frame','frameColor',['black','white','natural','brown']]
  ])if(values.includes(p.get(query)))out[field]=p.get(query);
  return out;
 }
 const api={selection};if(typeof module==='object'&&module.exports)module.exports=api;else root.PrintAdDestination=api;
})(typeof window==='object'?window:globalThis);
