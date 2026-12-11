const {test}=require('node:test'),assert=require('node:assert/strict'),A=require('../scripts/lib/print-artwork.cjs');
test('personal atlas label choice survives normalization across the catalog without changing projection',()=>{for(const id of Object.keys(A.catalog)){const off=A.artwork(id,true,{atlasLabels:false}),on=A.artwork(id,true);assert.equal(A.R.normalize(on.design).atlasLabels,true);assert.equal(off.design.atlasLabels,false);assert.ok(off.svg.includes('data-clean-personal-map'));assert.ok(!on.svg.includes('data-clean-personal-map'));assert.deepEqual(A.R.projection(off.data,off.design).box,A.R.projection(on.data,on.design).box);assert.deepEqual(on.design.markers,off.design.markers);}});

test("curated remains clean and explicit saved label choices survive",()=>{assert.equal(A.artwork("maui",true,{atlasPreset:"maui-highlights"}).design.atlasLabels,false);for(const atlasLabels of [true,false])assert.equal(A.R.normalize(A.artwork("maui",true,{atlasLabels}).design).atlasLabels,atlasLabels);});
test('labels-on atlases keep customer place names in the index and Molokini close to its anchor',()=>{
 for(const size of Object.keys(A.R.sizes)){
  const a=A.artwork('maui',true,{size}),p=A.R.projection(a.data,a.design);
  const index=a.design.markers.findIndex(m=>m.label==='Molokini'),anchor=p.project(a.design.markers[index].pos);
  const m=a.svg.match(new RegExp('data-memory-number="'+(index+1)+'" cx="([\\d.]+)" cy="([\\d.]+)"'));
  assert.ok(m);assert.ok(Math.hypot(+m[1]-anchor[0],+m[2]-anchor[1])<=49,'Molokini should stay near its geographic anchor');
 }
 const a=A.artwork('maui',true,{markers:[{pos:[-156.4967,20.6313],label:'My Secret Cove',icon:'beach'}]});
 assert.ok(!a.svg.includes('data-memory-location="My Secret Cove"'));
 assert.ok(!/data-label-placement="[^"]+"[^>]*>My Secret Cove<\/text>/.test(a.svg));
 assert.ok(a.svg.includes('My Secret Cove'));
});
