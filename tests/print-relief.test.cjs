const {test}=require('node:test'),assert=require('node:assert/strict'),R=require('../prints/render');
test('relief preference survives normalization independently of contour controls',()=>{
 assert.equal(R.normalize({relief:false}).relief,false);
 assert.equal(R.normalize({relief:true,terrain:false,bathymetry:false}).relief,true);
});
test('measured relief uses palette colors in its key and can be removed entirely',()=>{
 const data=require('../prints/data/kahoolawe.json');
 for(const theme of ['linen','coastal','pacific']){
  const design={...R.defaults,city:'kahoolawe',theme,legend:false,markers:[],terrain:false,bathymetry:false};
  const s=R.render(data,design);assert.ok(s.includes('data-relief-key="true"'));
  const colors=[...s.matchAll(/data-relief-band="[^"]+" fill="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(colors.length,10);for(const color of colors)assert.ok(s.slice(s.indexOf('data-relief-key')).includes('fill="'+color+'"'));
  assert.ok(!s.includes('data-elevation='));
  const plain=R.render(data,{...design,relief:false,terrain:true});
  assert.ok(!plain.includes('data-relief-band='));assert.ok(!plain.includes('data-relief-key='));assert.ok(!plain.includes('data-terrain-relief='));assert.ok(plain.includes('data-elevation='));
 }
});
test('each island contains the same non-overlapping elevation and depth intervals',()=>{
 for(const id of ['maui','oahu','kauai','hawaii','molokai','lanai','niihau','kahoolawe']){
  const d=require('../prints/data/'+id+'.json');assert.equal(d.reliefBands.length,10);
  for(const kind of ['land','ocean']){const bands=d.reliefBands.filter(b=>b.kind===kind);bands.forEach((b,i)=>{assert.equal(b.index,i);assert.ok(b.max>b.min);if(i)assert.equal(b.min,bands[i-1].max);});assert.ok(bands.some(b=>b.polygons.length));}
 }
});
