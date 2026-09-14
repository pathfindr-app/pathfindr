const {test}=require('node:test'),assert=require('node:assert/strict'),R=require('../prints/render'),lettering=require('../prints/assets/fonts/lettering');
const ids=['oahu','kauai','hawaii','molokai','lanai','niihau','kahoolawe'];
for(const id of ids)test(`${id}: whole-island framing, real contours and close labels at each print size`,()=>{
 const data=require('../prints/data/'+id+'.json');assert.ok(data.terrain.length>20);assert.ok(data.contours.length>20);assert.ok(data.placeCatalog.length>=20);
 for(const size of ['8x10','12x16','18x24']){
  const design={...R.defaults,city:id,title:data.name.toUpperCase(),subtitle:data.subtitle,size,memoryLayout:true,roads:'none',labelScale:.8,markers:[]};assert.equal(R.normalize(design).city,id);
  const p=R.projection(data,design);for(const q of [[data.bounds[0],data.bounds[1]],[data.bounds[2],data.bounds[3]]]){const[x,y]=p.project(q);assert.ok(x>=p.box.x-.01&&x<=p.box.x+p.box.w+.01&&y>=p.box.y-.01&&y<=p.box.y+p.box.h+.01,'primary extent must fit');}
  const svg=R.render(data,design);assert.ok(!/NaN[ ,"]/.test(svg));assert.ok(svg.includes('Scale of Miles'));assert.ok(svg.includes('Engraved north compass'));assert.ok(svg.includes('USGS · UH HMRG'));
  const labelMatches=[...svg.matchAll(/<text data-label-placement="[^"]+"([^>]+)>([^<]+)<\/text>/g)];assert.ok(labelMatches.length>=Math.min(7,data.editorialNames.length));
  for(const[,attrs,encoded]of labelMatches){const name=encoded.replaceAll('&apos;',"'").replaceAll('&amp;','&');const source=(data.cartographicFeatures||[]).find(l=>l.name===name)||data.labels.find(l=>l.name===name);if(!source)continue;const attr=k=>Number(attrs.match(new RegExp('(?:^| )'+k+'="([^"]+)"'))?.[1]);const fs=attr('font-size'),style=attrs.includes('font-style="italic"')?'italic':attr('font-weight')>=600?'bold':'regular',titleBounds=lettering.bounds(name,fs,style,.15),lineWidth=source.sublabel?Math.max(lettering.measure(name,fs,style,.15),source.sublabel.length*7*.46):0,b=source.sublabel?{x:-lineWidth/2,y:-fs,w:lineWidth,h:fs+8}:titleBounds,x=attr('x')+b.x,y=attr('y')+b.y,[ax,ay]=p.project(source.pos);const gap=Math.hypot(Math.max(x-ax,0,ax-x-b.w),Math.max(y-ay,0,ay-y-b.h));assert.ok(gap<=8.1,`${name} is ${gap}px from its anchor`);}
 }
});

test('editorial samples fit the print without clipping and preserve longer descriptions',()=>{
 const entries=require('../prints/data/editorial-memories.json');
 for(const [id,markers]of Object.entries(entries)){
  for(const marker of markers){
   assert.equal(R.fitMemoryProse(marker.description+' '+marker.note,342,4).overflow,false,id+': '+marker.label);
   assert.equal(R.normalize({city:id,markers:[marker]}).markers[0].description,marker.description);
  }
 }
 assert.equal(R.fitMemoryProse('W'.repeat(300),342,3).overflow,true);
 assert.equal(R.fitMemoryProse('A quiet afternoon.',342,3).size,10.25);
});
