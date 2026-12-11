'use strict';
const catalog=require('./supplier-catalog.cjs');
function printArea(sku,country,attributes){
 const product=catalog.products[sku];
 const variants=product?.variants.filter(v=>v.countries.includes(country)&&Object.entries(attributes).every(([k,value])=>v.attributes[k]===value));
 if(!variants?.length)throw Object.assign(Error('This finish is not available for the selected size and destination.'),{status:400});
 const signatures=new Set(variants.map(v=>v.width+'x'+v.height));
 if(signatures.size!==1)throw Error('Supplier print area is ambiguous for this finish.');
 return {width:variants[0].width,height:variants[0].height};
}
module.exports={printArea};
