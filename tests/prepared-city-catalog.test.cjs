const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const {digest,validate,build}=require('../scripts/lib/city-package.cjs');
const catalogDir=path.join(__dirname,'../data/city-catalog');
const inventory=JSON.parse(fs.readFileSync(path.join(catalogDir,fs.readdirSync(catalogDir).find(f=>f.startsWith('inventory.')))));
const places=inventory.shards.flatMap(s=>JSON.parse(fs.readFileSync(path.join(__dirname,'..',s.path))).places);
test('inventory hashes, all fifty states and priority tiers, country coverage and ten facts',()=>{
 for(const s of inventory.shards){const bytes=fs.readFileSync(path.join(__dirname,'..',s.path));assert.equal(digest(bytes),s.sha256);assert.equal(bytes.length,s.bytes);}
 const us=places.filter(p=>p.countryCode==='US'&&p.kind==='city');assert.equal(us.length,2500);
 const states=[...new Set(us.map(p=>p.regionCode))];assert.equal(states.length,50);
 for(const state of states){const group=us.filter(p=>p.regionCode===state);assert.equal(group.length,50);assert.equal(group.filter(p=>p.selection.priority===1).length,2);}
 assert.equal(inventory.countryRanking.length,50);assert.equal(new Set(inventory.countryRanking.map(c=>c.code)).size,50);assert.ok(!inventory.countryRanking.some(c=>c.code==='US'));
 for(const country of inventory.countryRanking){const count=places.filter(p=>p.countryCode===country.code&&p.kind==='city').length;assert.equal(count,inventory.shortfalls.find(s=>s.scope===country.code)?.available||200);}
 const ids=new Set(places.map(p=>p.id));assert.equal(ids.size,places.length);
 for(const p of places){assert.equal(p.facts.length,10);assert.equal(new Set(p.facts.map(f=>f.key)).size,10);assert.ok(p.facts.every(f=>f.sourceUrl.startsWith('https://')));assert.ok(!p.parentId||ids.has(p.parentId));assert.equal(p.mapStatus,'not-prepared');}
 for(const name of ['Manhattan','Brooklyn','Queens','Bronx','Staten Island']){const p=places.find(p=>p.name===name&&p.regionCode==='NY');assert.equal(p.parentId,'geonames:5128581');assert.equal(p.kind,'district');}
});
const packageFiles=fs.readdirSync(path.join(__dirname,'../data/city-packages'));
const pack=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/city-packages',packageFiles.find(f=>f.startsWith('geonames-4164138.')))));
test('Miami draft validates roads, sourced names, coastline rings, facts; boundary stays unresolved',()=>{
 const report=validate(pack);assert.deepEqual(report.errors,[]);assert.ok(report.metrics.nodes>1000);assert.ok(report.metrics.coastline.points>10);assert.equal(report.metrics.boundary.status,'needs-source');assert.equal(report.approved,false);
 const broken=structuredClone(pack);broken.roads.elements.find(e=>e.type==='way').nodes.push(-1);assert.ok(validate(broken).errors.includes('Missing road node'));
 const corrupt=structuredClone(pack);corrupt.labels[0].pos=[0,0];assert.equal(validate(corrupt).valid,false);
 const noFacts=structuredClone(pack);noFacts.facts.pop();assert.equal(validate(noFacts).valid,false);
 const coast=structuredClone(pack);coast.coastline.geometry.coordinates=[];assert.equal(validate(coast).valid,false);
});
function runtime({status='approved',corrupt=false}={}){
 const payload=JSON.stringify(pack),version=digest(payload),url=`/data/city-packages/test.${version}.json`;
 const entry={placeId:pack.placeId,status,version,sha256:version,url,bytes:Buffer.byteLength(payload)};
 const manifest=JSON.stringify({schemaVersion:1,packages:[entry]}),mh=digest(manifest),descriptor={url:`/data/city-packages/manifest.${mh}.json`,sha256:mh,bytes:Buffer.byteLength(manifest)};
 const calls=[],context={window:{},location:{href:'https://example.test/',origin:'https://example.test'},URL,crypto:crypto.webcrypto,Uint8Array,TextDecoder,fetch:async url=>{calls.push(url);const text=url.endsWith(`${mh}.json`)?manifest:corrupt?payload+' ':payload;return {ok:true,arrayBuffer:async()=>new TextEncoder().encode(text).buffer};}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../engine/prepared-maps.js'),'utf8'),context);
 return {api:context.window.PathfindrPreparedMaps,context,calls,descriptor,version};
}
test('cold exact-version load uses only immutable same-origin assets and bundles ten facts',async()=>{
 const r=runtime();const p=await r.api.load(r.descriptor,pack.placeId,r.version);assert.equal(r.calls.length,2);assert.ok(r.calls.every(u=>u.startsWith('https://example.test/data/city-packages/')));assert.equal(p.facts.length,10);assert.equal(r.context.window.PathfindrCityPacks[p.location.packId],p);
});
test('draft, missing and corrupted packages fail closed, never query Overpass',async()=>{
 for(const options of [{status:'prepared-draft'},{corrupt:true},{}]){const r=runtime(options);await assert.rejects(r.api.load(r.descriptor,pack.placeId,options.status||options.corrupt?r.version:'0'.repeat(64)));assert.ok(r.calls.length<=2);assert.ok(r.calls.every(u=>!u.includes('overpass')));assert.equal(Object.keys(r.context.window.PathfindrCityPacks||{}).length,0);}
});
test('package validation rejects incomplete source and road geometry outside bounds',()=>{
 assert.throws(()=>build({place:places[0],raw:{elements:[],remark:'timeout'},rawBytes:Buffer.from('{}'),bounds:[0,0,1,1]}),/Incomplete/);
 const p=structuredClone(pack);p.roads.elements.find(e=>e.type==='node').lat=0;assert.ok(validate(p).errors.includes('Road node outside coverage'));
});
test('city scenery cannot fall back to live queries for a missing prepared package',async()=>{
 const context={window:{addEventListener(){}},fetch:()=>assert.fail('must not fetch'),Map};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../engine/city-scene.js'),'utf8'),context);await assert.rejects(context.window.PathfindrCity.prepare({packId:'missing',lat:1,lng:1}),/live fallback is disabled/);
});
