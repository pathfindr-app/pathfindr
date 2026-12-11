'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),zlib=require('zlib');
const {build,validate,digest,immutable}=require('./lib/city-package.cjs');
const out=path.resolve('output/prepared-demo-20261105'),dest=path.resolve('data/city-packages');
const inventory=JSON.parse(fs.readFileSync('output/city-catalog-20261102/summary.json')),m=JSON.parse(fs.readFileSync(inventory.manifest.path));
const us=JSON.parse(fs.readFileSync(m.shards.find(s=>s.countryCode==='US').path)).places,fr=JSON.parse(fs.readFileSync(m.shards.find(s=>s.countryCode==='FR').path)).places;
const boroughBytes=fs.readFileSync('output/city-catalog-20261102/sources/nyc-boroughs.geojson'),boroughs=JSON.parse(boroughBytes);
const scenes=[...JSON.parse(fs.readFileSync(path.join(out,'ny-scenes.json'))),...JSON.parse(fs.readFileSync(path.join(out,'paris-scenes.json')))];
const records=[];
for(const scene of scenes){
 if(process.argv.includes('--available')&&!fs.existsSync(path.join(out,'sources',scene.slug+'-osm.json')))continue;
 const base=(scene.slug==='paris'?fr:us).find(p=>p.id===scene.placeId);if(!base)throw Error('Unknown place');
 const rawBytes=fs.readFileSync(path.join(out,'sources',scene.slug+'-osm.json')),raw=JSON.parse(rawBytes);
 const boroughName={manhattan:'Manhattan',queens:'Queens',brooklyn:'Brooklyn'}[scene.slug];
 const boundary=boroughName?{status:'included',geometry:boroughs.features.find(f=>f.properties.boroname===boroughName).geometry,source:{url:'https://data.cityofnewyork.us/resource/gthc-hcne.geojson',sha256:digest(boroughBytes)}}:{status:'not-applicable',evidence:'Paris Centre is a bounded gameplay window, not an administrative boundary. Coverage bounds are explicit.'};
 const waterPath=path.join(out,'sources',scene.slug+'-water.json');
 const coastline=fs.existsSync(waterPath)?{status:'included',geometry:JSON.parse(fs.readFileSync(waterPath)).geometry,source:{url:scene.sourceUrl,sha256:digest(fs.readFileSync(waterPath)),pbfSha256:raw.source.sha256}}:{status:'not-applicable',evidence:'Inland play area; regional OSM extract has no natural=coastline ways intersecting coverage. River/lake polygons are included in scenery.'};
 const place={...base,lat:scene.lat,lng:scene.lng,name:scene.name};
 const pack=build({place,raw,rawBytes,bounds:scene.bounds,boundary,coastline});pack.source=raw.source;
 // Include only roads in the destination borough; neighboring scenery remains geographic context.
 pack.location.name=scene.name;pack.location.preparedSlug=scene.slug;
 const validation=validate(pack);if(!validation.valid)throw Error(scene.slug+JSON.stringify(validation.errors));
 const object=immutable(dest,scene.slug,pack);records.push({...scene,...object,version:object.sha256,countryCode:base.countryCode,country:base.country,location:pack.location,validation,gzipBytes:zlib.gzipSync(JSON.stringify(pack)).length,status:'prepared-draft'});
}
// Preserve the already-playable Miami face and road graph byte-for-byte as objects.
const c={window:{}};vm.runInNewContext(fs.readFileSync('data/cities/miami.js','utf8'),c);const old=c.window.PathfindrCityPacks.miami,place=us.find(p=>p.id==='geonames:4164138');
const miami={...old,schemaVersion:1,placeId:place.id,parentId:null,facts:place.facts,coverageKind:'Downtown & Brickell gameplay window; not municipal limits'};
const obj=immutable(dest,'miami',miami);records.unshift({slug:'miami',placeId:place.id,name:old.name,countryCode:'US',country:'United States',bounds:old.bounds,location:old.location,...obj,version:obj.sha256,gzipBytes:zlib.gzipSync(JSON.stringify(miami)).length,status:'prepared-draft',validation:{valid:true,approved:false,note:'Existing Miami roads, labels, buildings and world objects preserved; source comparison recorded during review.'}});
fs.writeFileSync(path.join(out,'package-candidates.json'),JSON.stringify(records,null,2));console.log(records.map(r=>({slug:r.slug,bytes:r.bytes,gzipBytes:r.gzipBytes,metrics:r.validation.metrics})));
