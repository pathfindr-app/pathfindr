const {test}=require('node:test'),assert=require('node:assert/strict'),A=require('../scripts/lib/print-artwork.cjs');
function group(svg,opening){const start=svg.indexOf(opening);assert.ok(start>=0,opening);const re=/<g\b[^>]*>|<\/g>/g;re.lastIndex=start+opening.length;let depth=1,m;while(depth&&(m=re.exec(svg)))depth+=m[0]==='</g>'?-1:1;return svg.slice(start+opening.length,m.index);}
test('label-free personal atlases contain numbered markers but no map labels throughout the catalog',()=>{
 for(const id of Object.keys(A.catalog))for(const size of Object.keys(A.R.sizes)){
  const a=A.artwork(id,true,{size,theme:'linen',texture:false,atlasLabels:false});
  const map=group(a.svg,'<g data-map-content="true">');
  assert.match(map,/data-clean-personal-map="true"/);
  assert.doesNotMatch(map,/data-shared-cartography|data-place-ink|data-marine-label|aria-label="[^"]* depth"/);
  const texts=[...map.matchAll(/<text\b[^>]*>(.*?)<\/text>/g)].map(m=>m[1]);
  assert.ok(texts.every(t=>/^\d+$/.test(t)),id+' '+size+': '+texts.join(', '));
  assert.match(map,/data-depth=/,id+' retains ocean contours');
  assert.ok(!/NaN[ ,"]|Infinity[ ,"]/.test(a.svg));
  const badges=[...a.svg.matchAll(/data-legend-number="(\d+)"[^>]*><g[^>]*><circle[^>]*cx="([^"]+)" cy="([^"]+)"/g)].map(m=>({n:+m[1],x:+m[2],y:+m[3]}));
  assert.equal(badges.length,10,id+' complete index');
  for(let i=0;i<5;i++){
    assert.equal(badges[i].x,75,id+' left column anchor');
    assert.equal(badges[i+5].x,477,id+' right column anchor');
    assert.equal(badges[i].y,badges[i+5].y,id+' matching row centers');
    if(i)assert.ok(Math.abs(badges[i].y-badges[i-1].y-58)<.001,id+' uniform row rhythm');
  }


 }
});
test('standalone maps retain detailed geographic lettering and no memory prose',()=>{
 const map=A.artwork('maui',false),atlas=A.artwork('maui',true);
 for(const name of ['ʻAlalākeiki Channel','Pacific Ocean','Keālia Pond','Māʻalaea Harbor'])assert.ok(map.svg.includes('data-applied-review="text:'+name+':0"'),name);
 assert.ok(map.svg.includes('Kealaikahiki Channel'));assert.ok(!map.svg.includes('Our first snorkel trip together.'));assert.ok(!atlas.svg.includes('Our first snorkel trip together.'));
});
test('standalone maps keep bathymetry but omit depth labels in every catalog size',()=>{
 for(const id of Object.keys(A.catalog))for(const size of Object.keys(A.R.sizes)){
  const {svg}=A.artwork(id,false,{size});
  assert.doesNotMatch(svg,/aria-label="[^"]* depth"/,id+' '+size);
  assert.match(svg,/data-depth=/,id+' '+size+' retains depth contours');
 }
});
test('Maui bathymetry source covers every default product frame',()=>{
 for(const personal of [true,false])for(const size of Object.keys(A.R.sizes)){
  const {data,design}=A.artwork('maui',personal,{size}),p=A.R.projection(data,design),b=p.box;
  const [west,south,east,north]=data.oceanSource.bounds;
  for(const point of [[b.x,b.y],[b.x+b.w,b.y+b.h]]){
   const [lon,lat]=p.unproject(point);
   assert.ok(lon>west&&lon<east&&lat>south&&lat<north,personal+' '+size);
  }
 }
});
test('ocean relief extends past all four frame edges in every catalog edition and size',()=>{
 for(const id of Object.keys(A.catalog))for(const personal of [true,false]){
  const {data,design}=A.artwork(id,personal);
  const edition=A.R.editionData(data,design);
  // Ibiza's clean atlas intentionally hides relief bands. Validate its source
  // coverage, without requiring that optional visual layer to be switched on.
  const bands=edition.reliefBands.some(b=>b.kind==='ocean')?edition.reliefBands:data.reliefBands;
  const points=bands.filter(b=>b.kind==='ocean').flatMap(b=>b.polygons.flatMap(p=>p.flat()));
  const [west,south,east,north]=points.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[Infinity,Infinity,-Infinity,-Infinity]);
  for(const size of Object.keys(A.R.sizes)){
   const p=A.R.projection(edition,{...design,size}),b=p.box;
   for(const corner of [[b.x,b.y],[b.x+b.w,b.y+b.h]]){
    const [lon,lat]=p.unproject(corner);
    assert.ok(lon>west&&lon<east&&lat>south&&lat<north,id+' '+(personal?'atlas':'map')+' '+size+' source coverage');
   }
  }
 }
});
test('ready-made personal atlas also suppresses depth and geographic labels',()=>{
 const a=A.artwork('maui',true,{atlasPreset:'maui-highlights'}),map=group(a.svg,'<g data-map-content="true">');
 assert.match(map,/data-clean-personal-map/);assert.doesNotMatch(map,/aria-label="[^"]* depth"|data-marine-label|data-place-ink/);
});

test('optional personalization occupies the bottom corners without replacing header phrases',()=>{
 for(const id of Object.keys(A.catalog))for(const size of Object.keys(A.R.sizes)){
  const blank=A.artwork(id,true,{size,familyName:'',tripStart:'',tripEnd:''});
  const personal=A.artwork(id,true,{size,familyName:'Smith',tripStart:'2026-06-12',tripEnd:'2026-06-21'});
  for(const art of [blank,personal]){
   assert.ok(art.svg.includes('Topography &amp; Bathymetry'),id);
   assert.ok(art.svg.includes('Mauka to Makai'),id);
   assert.equal(art.design.markers.some(m=>m.note),false);
   for(const marker of art.design.markers)assert.equal(A.R.memoryCopyFit(marker.description,'').overflow,false,id+': '+marker.label);
  }
  assert.equal(blank.design.visitDates,'');assert.equal(blank.design.dedication,'');
  const h=+personal.svg.match(/viewBox="0 0 900 ([\d.]+)"/)[1];
  assert.ok(personal.svg.includes('x="66" y="'+(h-27)+'"'),id);
  assert.ok(personal.svg.includes('x="834" y="'+(h-27)+'"'),id);
  assert.ok(personal.svg.includes(A.R.escape(personal.design.visitDates)),id);
 }
});
