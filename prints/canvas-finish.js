/* One canvas specification for the preview and the supplier artwork. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./render.js'));
 else root.PrintCanvasFinish=factory(root.PrintRenderer);
})(typeof window!=='undefined'?window:this,function(R){
 'use strict';
 function specification(design){
  const size=R.sizes[design.size]||R.sizes['8x10'],theme=R.themes[design.theme]||R.themes.linen;
  // Prodigi's 38 mm canvas uses 2 inches per edge: 1.5 inch side + 0.5 inch rear fold.
  // https://www.prodigi.com/faq/canvases/ . Verify a physical sample before opening orders.
  const dpi=300,bleed=2*dpi,frontWidth=size.w*dpi,frontHeight=size.h*dpi;
  return {color:theme.paper,depthMm:38,dpi,bleed,frontWidth,frontHeight,width:frontWidth+2*bleed,height:frontHeight+2*bleed,wrap:'ImageWrap'};
 }
 return {specification};
});
