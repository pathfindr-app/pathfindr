const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../prints/server/commerce.cjs'),V=require('../prints/server/supplier-catalog.cjs'),Canvas=require('../prints/canvas-finish.js');
test('every offered physical size, finish and destination matches a recorded supplier variant',()=>{
 for(const size of ['8x10','12x16','18x24'])for(const country of ['US','GB','CA','AU','DE','FR'])for(const format of ['print','framed','canvas'])for(const color of format==='framed'?['natural','brown','black','white']:['natural'])for(const paper of format==='print'?['fine-art','cotton']:['fine-art']){
  const p=C.product(size,country,format,color,paper),v=V.products[p.sku].variants.find(v=>v.countries.includes(country)&&Object.entries(p.attributes).every(([k,value])=>v.attributes[k]===value));assert.ok(v);assert.deepEqual(p.printArea,{width:v.width,height:v.height});
  if(format==='canvas'){const spec=Canvas.specification({size,theme:'moss'});assert.equal(spec.width,v.width);assert.equal(spec.height,v.height);}else{assert.equal(p.width,v.width);assert.equal(p.height,v.height);}
 }
});
test('12x16 black and white frames use their supplier print areas',()=>{for(const color of ['black','white']){const p=C.product('12x16','US','framed',color);assert.equal(p.width,3614);assert.equal(p.height,4795);}});
