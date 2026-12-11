'use strict';
const sharp=require('sharp'),Canvas=require('../canvas-finish.js');
async function rasterize(svg,product,design){
 let image=sharp(Buffer.from(svg),{limitInputPixels:50_000_000}).resize(product.width,product.height,{fit:'contain',background:require('../render.js').themes[design?.theme]?.paper||'#ffffff'});
 if(design?.deliveryFormat==='canvas'){
  const spec=Canvas.specification(design);
  if(product.printArea&&(product.printArea.width!==spec.width||product.printArea.height!==spec.height))throw Error('Canvas export does not match the verified supplier print area.');
  if(product.width!==spec.frontWidth||product.height!==spec.frontHeight)throw Error('Canvas front dimensions do not match the approved artwork.');
  image=image.extend({top:spec.bleed,bottom:spec.bleed,left:spec.bleed,right:spec.bleed,background:spec.color});
 }
 image=image.withMetadata({density:300});
 return (product.mime==='image/jpeg'?image.flatten({background:'#ffffff'}).jpeg({quality:100,chromaSubsampling:'4:4:4'}):image.png()).toBuffer();
}
module.exports={rasterize};
