/* Public product facts shared by the shop, builder, editor, and checkout. */
(function(root,factory){
 const catalog=factory();
 if(typeof module==='object'&&module.exports)module.exports=catalog;
 if(root)root.PrintProducts=catalog;
})(typeof window==='undefined'?null:window,function(){
 'use strict';
 const editions={
  map:{name:'Island map',description:'The finished cartography on its own.',query:'map',priceGroup:'map'},
  atlas:{name:'Personal atlas',description:'Up to ten places, with names, dates, and memories.',query:'atlas',priceGroup:'atlas'},
  curated:{name:'Mauka to Makai',headerLeft:'Topography & Bathymetry',description:'Ten Maui places, finished as shown or ready to edit.',query:'curated',island:'maui',priceGroup:'atlas',preset:'maui-highlights',physicalRelease:'manual-stamp'}
 };
 const prices={
  map:{digital:1500,print:{'8x10':4900,'12x16':6900,'18x24':8900}},
  atlas:{digital:2400,print:{'8x10':5900,'12x16':7900,'18x24':9900}},
  framedMinimum:{'8x10':9500,'12x16':11500,'18x24':15500},
  cottonUpgrade:{'8x10':1000,'12x16':1500,'18x24':2000}
 };
 function edition(id){const found=editions[id];if(!found)throw Error('Unknown print edition: '+id);return found;}
 function editionForDesign(design){return design.atlasPreset==='maui-highlights'?'curated':design.memoryLayout?'atlas':'map';}
 function checkoutHold(id,format){return edition(id).physicalRelease&&format!=='digital'?'Physical '+edition(id).name+' orders are paused while hand-stamped fulfillment is arranged.':null;}
 function retailCents(id,format='print',size='8x10',paperType='fine-art'){
  if(!Object.hasOwn(prices.map.print,size))throw Error('Unknown print size: '+size);
  const group=edition(id).priceGroup;
  if(format==='digital')return prices[group].digital;
  if(format==='framed')return prices.framedMinimum[size];
  if(format==='canvas')return null;
  if(format!=='print')throw Error('Unknown print format: '+format);
  return prices[group].print[size]+(paperType==='cotton'?prices.cottonUpgrade[size]:0);
 }
 function money(cents){return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(cents/100);}
 function hydratePrices(document){for(const element of document.querySelectorAll('[data-product-price]')){const [id,format='print',size='8x10',paperType='fine-art']=element.dataset.productPrice.split(':');element.textContent=money(id==='cotton'?prices.cottonUpgrade[size]:retailCents(id,format,size,paperType));}}
 function items(islands){return Object.entries(islands).flatMap(([island,meta])=>['atlas','map',...(island==='maui'?['curated']:[])].map(id=>({id:island+':'+id,island,edition:id,name:id==='curated'?editions.curated.name:meta.name+' · '+editions[id].name,description:editions[id].description,query:'/prints/builder?island='+island+'&product='+editions[id].query,review:'/prints/review?island='+island+'&product='+id,guide:id==='curated'?'/prints/maui-guide':null,preview:id==='curated'?'/prints/assets/maui-highlights-map.jpg':`/prints/assets/editions/${island}${id==='atlas'?'-memories':''}.jpg`,digitalCents:retailCents(id,'digital'),printFromCents:retailCents(id,'print'),physicalRelease:editions[id].physicalRelease||null})));
 }
 if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>hydratePrices(document));else hydratePrices(document);}
 return Object.freeze({editions,prices,edition,editionForDesign,checkoutHold,retailCents,money,hydratePrices,items});
});
