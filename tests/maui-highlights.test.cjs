'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../prints/render.js'),H=require('../prints/maui-highlights.js').MauiHighlights;
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const meta={name:'Maui',subtitle:'MAUI · THE VALLEY ISLE · HAWAIIAN ARCHIPELAGO',theme:'clay'};
test('premade Maui atlas is a complete, undated product with optional personalization',()=>{
 const design=R.productDesign('maui',meta,true,{atlasPreset:H.id,theme:'moss',markers:H.markers()});
 assert.equal(design.markers.length,10);
 assert.equal(design.familyName,'');assert.equal(design.tripStart,'');assert.equal(design.tripEnd,'');
 assert.equal(design.visitDates,'Mauka to Makai');assert.equal(design.dedication,'');
 assert(H.places.every(p=>p.locationSource.startsWith('https://')));
 assert(design.markers.every((m,i)=>m.description.length<H.places[i].description.length));
 assert(design.markers.every(m=>R.placeHeadingFits(m.label)&&!m.description.includes('—')));
 const named=R.normalize({...design,familyName:'Smith',tripStart:'2026-10-02',tripEnd:'2026-10-06'});
 assert.equal(named.dedication,'Smith ʻOhana');assert.match(named.visitDates,/2026/);
 const cleared=R.normalize({...named,familyName:'',tripStart:'',tripEnd:''});
 assert.equal(cleared.dedication,design.dedication);assert.equal(cleared.visitDates,design.visitDates);
 assert.equal(R.normalize({...design,dateMode:'resident',residentYear:''}).visitDates,'Mauka to Makai');
 const svg=R.render(require('../prints/data/maui.json'),design);
 assert(!svg.includes('Ten places, one remarkable island.'));
 assert(svg.includes('TEN PLACES ON MAUI'));
 assert(svg.includes('data-review-label="A PERSONAL ATLAS"'));
 assert(svg.includes('FOR THE ISLAND OF'));
 assert(svg.includes('LAND &amp; OCEAN</text>'));
 assert(svg.includes('Topography &amp; Bathymetry</text>'));
 assert(!svg.includes('LAND &amp; OCEAN · 2026 EDITION'));
 assert.equal((svg.match(/data-header-ornament="plumeria"/g)||[]).length,2);
 assert(svg.includes('Mauka to Makai</text>'));
 assert(!svg.includes('data-relief-key="true"'));
 assert(!svg.includes('data-place-ink="true"'));
 assert(!svg.includes('…'));
 assert(!svg.includes('data-print-attribution="true"'));
 const social=R.render(require('../prints/data/maui.json'),R.normalize({...design,socialFooter:true}));
 assert(social.includes('data-print-attribution="true"'));
 assert(social.includes('Make your own @ pathfindr.world/prints</text>')); 
 
 assert(social.includes('Instagram @pathfindrmaps'));
 assert(social.includes('Facebook Pathfindr Maps'));
 for(const artwork of [svg,social])for(const label of ['Lānaʻi','Kahoʻolawe','Pacific Ocean'])assert(!artwork.includes('aria-label="'+label+'"'));
 assert.equal(design.markers[3].label,'Honolua Bay');
 assert.equal(design.markers[6].label,'Waiʻānapanapa State Park');
 assert.deepEqual(design.markers[5].pos,require('../prints/data/maui.json').labels.find(p=>p.name==='Hāna').pos);
 assert(!R.render(require('../prints/data/maui.json'),R.normalize({...design,deliveryFormat:'digital'})).includes('data-print-attribution="true"'));
 const ordinary=R.productDesign('maui',meta,true);
 assert.equal(ordinary.atlasPreset,'');assert.equal(ordinary.markers.length,0);
 assert(!R.render(require('../prints/data/maui.json'),ordinary).includes('data-print-attribution="true"'));
 assert(R.render(require('../prints/data/maui.json'),named).includes('Smith ʻOhana'));
 assert(R.render(require('../prints/data/maui.json'),named).includes(named.visitDates));
 assert(!R.render(require('../prints/data/maui.json'),named).includes('data-print-attribution="true"'));
 assert(!R.render(require('../prints/data/maui.json'),R.normalize({...ordinary,socialFooter:true})).includes('data-print-attribution="true"'));
});
test('premade location badges remain separate even when places are edited close together',()=>{
 const map=require('../prints/data/maui.json');
 for(const markers of [H.markers(),H.markers().map(m=>({...m,pos:[-156.45,20.83]}))]){
  const design=R.productDesign('maui',meta,true,{atlasPreset:H.id,theme:'moss',markers});
  const svg=R.render(map,design);
  const badges=[...svg.matchAll(/data-memory-number="(\d+)" cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map(m=>({id:+m[1],x:+m[2],y:+m[3],r:+m[4]}));
  assert.equal(badges.length,10);
  assert.deepEqual(badges.map(b=>b.id),[1,2,3,4,5,6,7,8,9,10]);
  for(let i=0;i<badges.length;i++)for(let j=i+1;j<badges.length;j++)
   assert(Math.hypot(badges[i].x-badges[j].x,badges[i].y-badges[j].y)>badges[i].r+badges[j].r+3,`Badges ${i+1} and ${j+1} overlap`);
 }
});
test('Maui entry page leads to the builder with the current canonical starting map',()=>{
 const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'prints/maui-guide.html'),'utf8');
 const image=fs.readFileSync(path.join(root,'prints/assets/maui-highlights-map.jpg'));
 const version=crypto.createHash('sha256').update(image).digest('hex').slice(0,16);
 assert(html.includes(`/prints/assets/maui-highlights-map.jpg?v=${version}`));
 assert(html.includes('/prints/builder?island=maui&amp;product=curated'));
 assert(html.includes('/prints/builder?island=maui&amp;product=atlas'));
 assert(!html.includes('id="days"'));
});
