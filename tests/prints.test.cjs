const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const R = require('../prints/render.js');
const Routing = require('../prints/routing.js');
const Commerce = require('../prints/server/commerce.cjs');
const map = { id: 'miami', bounds: [0, 0, .01, .01], roads: [{kind:'residential',points:[[0,0],[.001,0],[.001,.001]]},{kind:'footway',points:[[0,0],[0,.001],[.001,.001]]}], surfaces: [], buildings: [] };
const env = { PRINTS_MODE: 'sandbox', PRINTS_ORIGIN: 'https://pathfindr.world', PRODIGI_API_KEY: 'test', STRIPE_SECRET_KEY: 'sk_test_sample', PRINTS_STRIPE_WEBHOOK_SECRET: 'whsec_sample', SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test' };
const quote = { shipmentMethod: 'Standard', costSummary: { items: { amount:'11.20',currency:'USD' }, shipping: { amount:'6.32',currency:'USD' } } };
test('SVG escapes untrusted content and exports every size at 300 DPI dimensions', async () => {
  for (const size of Object.keys(R.sizes)) {
    const svg = R.render(map, { ...R.defaults, size, title:'<script>alert("x")</script>', markers:[{pos:[.001,.001],label:'<image onload="x">',icon:'bad'}] });
    assert.ok(!svg.includes('<script>')); assert.ok(!svg.includes('<image'));
    const meta = await sharp(Buffer.from(svg)).metadata();
    assert.equal(meta.width,R.sizes[size].w*300); assert.equal(meta.height,R.sizes[size].h*300);
    assert.ok(!svg.includes('openstreetmap.org/copyright'), 'map face has no visible attribution');
  }
});
test('A* uses street edges, finds shortest paths, and rejects disconnected places', () => {
  const g = Routing.graph(map), result = Routing.astar(g,[0,0],[.001,.001]);
  assert.ok(result.meters>220&&result.meters<224); assert.equal(result.points.length,3);
  for(let i=1;i<result.points.length;i++){const a=g.nodes.indexOf(result.points[i-1]),b=g.nodes.indexOf(result.points[i]);assert.ok(g.edges[a].some(e=>e.to===b));}
  const split=Routing.graph({...map,roads:[...map.roads,{kind:'residential',points:[[.008,.008],[.009,.009]]}]});
  assert.throws(()=>Routing.astar(split,[0,0],[.009,.009]),/disconnected/);
  assert.throws(()=>Routing.astar(g,[10,10],[0,0]),/200 m/);
});
test('multiple home routes remain separate and normalization is bounded', () => {
  const result=Routing.connect(map,[{pos:[0,0]},{pos:[.001,0]},{pos:[0,.001]}]);
  assert.equal(result.routes.length,2);assert.deepEqual(result.routes[0][0],result.routes[1][0]);
  const d=R.normalize({...R.defaults,theme:'__proto__',size:'constructor',zoom:Infinity,route:[[NaN,1],[180,90]],markers:[{pos:[0,0],label:'a'.repeat(200)}]});
  assert.equal(d.theme,'coastal');assert.equal(d.size,'12x16');assert.equal(d.markers[0].label.length,60);assert.equal(d.route.length,0);
});
test('production fails closed and quotes never trust currency or invalid prices', () => {
  assert.throws(()=>Commerce.environment({}),/opens soon/);
  assert.throws(()=>Commerce.environment({...env,PRINTS_MODE:'live'}),/does not match/);
  assert.deepEqual(Commerce.quotePrice(quote,env),{item:2800,shipping:632,total:3432,supplierCost:1752});
  assert.throws(()=>Commerce.quotePrice({costSummary:{items:{amount:'1',currency:'EUR'}}}),/USD/);
  assert.throws(()=>Commerce.quotePrice({...quote,costSummary:{...quote.costSummary,items:{amount:'NaN',currency:'USD'}}}),/validated/);
});
function harness({ failSupplier=false, sendReceipt, sendReview, sendShipping, reviewRequired=false, envOverrides={}, shipments=[], charge={refunded:false,disputed:false,amount_refunded:0} }={}) {
  const rows = new Map(), calls=[],uploads=new Set();let supplierFailed=false,rasterized=0,paidSession={},sessionMetadata={};
  const db={from(){let action,values,filters=[];const query={insert(v){action='insert';values=v;return query;},update(v){action='update';values=v;return query;},select(){action='select';return query;},eq(k,v){filters.push([k,v]);return query;},is(k,v){filters.push([k,v]);return query;},single(){return query;},then(resolve,reject){return Promise.resolve().then(()=>{if(action==='insert'){if(rows.has(values.id))return{error:Error('duplicate')};rows.set(values.id,{...values});return{error:null};}const row=[...rows.values()].find(r=>filters.every(([k,v])=>(r[k]??null)===v));if(action==='update'&&row)Object.assign(row,values);return{data:row,error:row?null:Error('missing')};}).then(resolve,reject);}};return query;},storage:{from(){return{upload:async(path)=>{uploads.add(path);return{error:null};},createSignedUrl:async(path)=>uploads.has(path)?{data:{signedUrl:'https://example.supabase.co/private-art.png'},error:null}:{error:Error('missing')}};}}};
  const stripe={checkout:{sessions:{create:async(config,options)=>{calls.push({config,options});return{id:'cs_test_print',url:'https://checkout.stripe.com/test'};},retrieve:async()=>({payment_status:'paid',...paidSession,metadata:{...paidSession.metadata,...sessionMetadata},payment_intent:{latest_charge:charge}}),update:async(id,{metadata})=>{Object.assign(sessionMetadata,metadata);return{};},expire:async()=>{}}}};
  const service=Commerce.createService({env:{...env,PRINTS_REQUIRE_REVIEW:String(reviewRequired),...envOverrides},db,stripe,sendReceipt,sendReview,sendShipping,loadMap:async()=>map,rasterize:async()=>{rasterized++;return Buffer.from('png');},fetcher:async(url,options)=>{const body=options.body&&JSON.parse(options.body);calls.push({url,body});if(url.endsWith('/quotes'))return{ok:true,json:async()=>({quotes:[{...quote,shipmentMethod:body?.shippingMethod||'Standard'}]})};if(failSupplier&&!supplierFailed){supplierFailed=true;throw Error('timeout');}return{ok:true,json:async()=>({outcome:'Created',order:{id:'ord_test',shipments}})};}});
  return{service,rows,calls,uploads,setSession(s){paidSession=s;},get rasterized(){return rasterized;}};
}
test('paid checkout creates one supplier order across webhook replays and verifies order access', async () => {
  const h=harness(), id='6b542e91-77cb-4a62-b219-444a67457ac1';
  const checkout=await h.service.checkout({design:R.defaults,country:'US',requestId:id,proofApproved:true});
  const order=h.rows.get(id);assert.equal(order.total,6900);assert.notEqual(checkout.token,order.token_hash);
  assert.equal(order.status,'awaiting_payment');
  assert.equal(h.rasterized,0);
  assert.equal(Object.hasOwn(h.calls.find(c=>c.config).config,'automatic_payment_methods'),false, 'Checkout must not receive the PaymentIntent-only automatic_payment_methods option');
  const session={id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:6900,customer_details:{email:'buyer@example.com'},collected_information:{shipping_details:{name:'Test buyer',address:{line1:'Test delivery',city:'Test city',country:'US',postal_code:'12345'}}}};
  await h.service.fulfill(session);assert.equal(order.status,'submitted');assert.deepEqual(await h.service.fulfill(session),{duplicate:true});
  assert.equal(h.rasterized,1);
  assert.equal(h.calls.filter(c=>c.url?.endsWith('/orders')).length,1);
  const supplier=h.calls.find(c=>c.url?.endsWith('/orders')).body;assert.equal(supplier.idempotencyKey,id);assert.ok(supplier.items[0].assets[0].url.includes('private-art'));
  assert.equal(Object.hasOwn(supplier.recipient.address,'line2'),false,'Prodigi rejects empty optional address lines');
  assert.equal(Object.hasOwn(supplier.recipient.address,'stateOrCounty'),false);
  assert.ok((await h.service.status({id,token:checkout.token})).message.includes('TEST ORDER'));
  await assert.rejects(h.service.status({id,token:'a'.repeat(64)}),/not found/);
  assert.throws(()=>Commerce.fulfillmentPayload(order,{...session,amount_subtotal:1},'https://example.com'),/does not match/);
});
test('premade atlas cannot enter direct fulfillment while manual stamping is unresolved',async()=>{
  const h=harness(),id='6b542e91-77cb-4a62-b219-444a67457aa1';
  await assert.rejects(h.service.checkout({design:{...R.defaults,city:'maui',atlasPreset:'maui-highlights',deliveryFormat:'print'},country:'US',requestId:id,proofApproved:true}),/hand-stamped fulfillment is arranged/);
  assert.equal(h.rows.size,0);
});
test('supplier failure is retriable with the same idempotency key; unpaid sessions never print', async () => {
  const h=harness({failSupplier:true}),id='6b542e91-77cb-4a62-b219-444a67457ac2';
  await h.service.checkout({design:R.defaults,country:'US',requestId:id,proofApproved:true});
  const session={id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'unpaid',currency:'usd',amount_subtotal:6900,shipping_details:{name:'Test buyer',address:{line1:'Test delivery',city:'Test city',country:'US',postal_code:'12345'}}};
  assert.deepEqual(await h.service.fulfill(session),{skipped:true});
  session.payment_status='paid';await assert.rejects(h.service.fulfill(session),/timeout/);assert.equal(h.rows.get(id).status,'needs_attention');
  await h.service.fulfill(session);assert.equal(h.rows.get(id).status,'submitted');
  const sends=h.calls.filter(c=>c.url?.endsWith('/orders'));assert.equal(sends.length,2);assert.equal(sends[0].body.idempotencyKey,sends[1].body.idempotencyKey);
});
test('panning stays inside the cached map and scale represents ground distance', () => {
  for (const zoom of [1, 1.5, 2.5]) {
    const p=R.projection(map,{...R.defaults,zoom,offsetX:1,offsetY:-1});
    const sw=p.unproject([p.box.x,p.box.y+p.box.h]),ne=p.unproject([p.box.x+p.box.w,p.box.y]);
    assert.ok(sw[0]>=map.bounds[0]-1e-10 && sw[1]>=map.bounds[1]-1e-10);
    assert.ok(ne[0]<=map.bounds[2]+1e-10 && ne[1]<=map.bounds[3]+1e-10);
    const scale=R.scaleKey(p),a=p.unproject([450,500]),b=p.unproject([450+scale.length,500]);
    const distance=(b[0]-a[0])*Math.PI/180*6371000*Math.cos(a[1]*Math.PI/180);
    assert.ok(Math.abs(distance-scale.meters)<.01);assert.ok(scale.length<=145);
  }
});
test('named districts and streets export safely and can be independently hidden', () => {
  const named={...map,labels:[{name:'Old <Town>',type:'district',pos:[.005,.005]}],roads:[{kind:'primary',name:'River & Road',points:[[.002,.002],[.008,.002]]}]};
  const svg=R.render(named,{...R.defaults});
  assert.ok(svg.includes('Old &lt;Town&gt;'));assert.ok(svg.includes('River &amp; Road'));
  const hidden=R.render(named,{...R.defaults,streets:false,districts:false});
  assert.ok(!hidden.includes('Old &lt;Town&gt;'));assert.ok(!hidden.includes('River &amp; Road'));
});
test('custom map locations survive normalization and invalid coordinates are rejected', () => {
  const d=R.normalize({...R.defaults,city:'custom',location:{lat:55.9533,lon:-3.1883,radius:2000,name:'Edinburgh',description:'Scotland'},mapRevision:'a'.repeat(64)});
  assert.equal(d.city,'custom');assert.equal(d.location.name,'Edinburgh');assert.equal(d.mapRevision,'a'.repeat(64));
  assert.throws(()=>R.normalize({...d,location:{...d.location,lat:NaN}}),/coordinates/);
  assert.throws(()=>R.normalize({...d,location:{...d.location,radius:100000}}),/coordinates/);
});
test('live map conversion retains roads, district names, and polygon holes', () => {
  const P=require('../prints/server/places.cjs');
  const geometry=coords=>coords.map(([lon,lat])=>({lon,lat}));
  const source={elements:[{type:'way',id:1,tags:{highway:'residential',name:'High Street'},geometry:geometry([[0,0],[.01,.01]])},{type:'node',id:2,lat:.005,lon:.005,tags:{place:'quarter',name:'Old Town'}},{type:'relation',id:3,tags:{natural:'water'},members:[{type:'way',ref:4,role:'outer',geometry:geometry([[0,0],[.01,0],[.01,.01],[0,.01],[0,0]])},{type:'way',ref:5,role:'inner',geometry:geometry([[.002,.002],[.003,.002],[.003,.003],[.002,.002]])}]}]};
  const map=P.convert(source,{lat:.005,lon:.005,name:'Town',description:'Country'},[0,0,.01,.01]);
  assert.equal(map.roads[0].name,'High Street');assert.equal(map.labels[0].name,'Old Town');assert.equal(map.surfaces[0].rings.length,2);assert.match(map.revision,/^[a-f0-9]{64}$/);
  assert.equal(P.convert(source,{lat:.005,lon:.005,name:'Other title'},[0,0,.01,.01]).revision,map.revision);
});
test('custom checkout refuses changed map geography before creating a payment session', async () => {
  const h=harness();
  await assert.rejects(()=>h.service.checkout({requestId:'5b542e91-77cb-4a62-b219-444a67457ac1',proofApproved:true,country:'US',design:{...R.defaults,city:'custom',location:{lat:55.95,lon:-3.18,radius:1000,name:'Edinburgh'},mapRevision:'a'.repeat(64)}}),/Map data has changed/);
  assert.equal(h.calls.filter(c=>c.config).length,0);
});
test('regional maps support 25-mile width and radius with a bounded major-road query', () => {
  const P=require('../prints/server/places.cjs');
  for(const radius of [20116.8,40233.6]){
    const location={lat:55.95,lon:-3.18,radius,name:'Edinburgh'};
    const d=R.normalize({...R.defaults,city:'custom',location});assert.equal(d.location.radius,radius);
    const plan=P.requestPlan(location);assert.equal(plan.regional,true);
    assert.ok(Math.abs((plan.bounds[3]-plan.bounds[1])*111320-2*radius)<.001);
    assert.match(plan.query,/motorway\|trunk\|primary/);assert.ok(!plan.query.includes('way[highway]'));
  }
  assert.equal(P.requestPlan({lat:55.95,lon:-3.18,radius:4000}).regional,false);
});
test('Hawaiian diacritics normalize to NFC and Maui retains detailed geography', () => {
  const d=R.normalize({...R.defaults,city:'maui',title:'Ki\u0304hei · Hawaiʻi',labelScale:.8});
  assert.equal(d.title,'Kīhei · Hawaiʻi');assert.equal(d.labelScale,.8);
  const maui=require('../prints/data/maui.json');assert.ok(maui.roads.length>14000);
  for(const name of ['Kīhei','Pāʻia','Kahului','Hāna','Haʻikū'])assert.ok(maui.labels.some(l=>l.name===name),name);
  assert.ok(maui.contours.every(c=>c.depth>0&&c.points.every(p=>p.every(Number.isFinite))));
  const svg=R.render(maui,d);assert.ok(svg.includes('data-depth="'));assert.ok(svg.includes('Kahului'));
  const hidden=R.render(maui,{...d,bathymetry:false,terrain:false});assert.ok(!hidden.includes('data-depth="'));assert.ok(!hidden.includes('data-elevation="'));
  assert.ok(svg.includes('UH HMRG / PacIOOS'));
});

test('Maui keepsake exports climate, balanced coordinates and optional paper texture', () => {
  const maui=require('../prints/data/maui.json');
  const design={...R.defaults,city:'maui',climate:true,roads:'none',townDetail:'essential',title:'Maui',markers:[{pos:[-156.45,20.76],label:'Our favorite beach',icon:'favorite'}]};
  const svg=R.render(maui,design);
  const border=svg.match(/aria-label="Latitude and longitude border"[\s\S]*?<\/g>/)[0];
  assert.ok(border.includes('′W'));
  assert.ok(border.includes('data-border-axis="longitude"'));
  assert.ok(border.includes('′N'));
  assert.ok(border.includes('data-border-axis="latitude"'));
  const values=[...border.matchAll(/data-coordinate="([^"]+)"/g)].map(m=>Number(m[1])*60);
  assert.ok(values.length>4);assert.ok(values.every(v=>Math.abs(v-Math.round(v))<1e-7));
  assert.ok(svg.includes('NOAA 1991–2020 normals'));
  assert.ok(svg.includes('Our Favorite Beach'));
  assert.ok(svg.includes('paper-grain'));
  const clean=R.render(maui,{...design,climate:false,texture:false,legend:false});
  assert.ok(!clean.includes('paper-grain'));
  assert.ok(!clean.includes('Rain through the year'));
  assert.ok(!svg.includes('Slope-following terrain engraving'));
  assert.ok(svg.includes('data-elevation='));
  assert.ok(maui.hachures.every(h=>h.points.flat().every(Number.isFinite))); 
  assert.ok(clean.includes('>Our Favorite Beach</text>')); // Selected beaches retain a direct label even without the memory index.
});

test('Maui gazetteer references stay paired with visible indexed places and remain separate from personal pins',()=>{
 const map=require('../prints/data/maui.json');
 const d={...R.defaults,city:'maui',size:'8x10',gazetteer:true,theme:'survey',townDetail:'essential',labelScale:.8,roads:'none'};
 assert.equal(R.normalize(d).climate,false);
 assert.equal(map.gazetteer.length,27);
 const svg=R.render(map,d);
 for(const item of map.gazetteer){assert.ok(svg.includes(`aria-label="${R.escape(item.code+' '+item.name)}"`));assert.ok(svg.includes(R.escape(item.name)));}
 const labels=[...svg.matchAll(/<text data-label-placement=[^>]*>([^<]+)<\/text>/g)].map(m=>m[1]).join(' ');
 for(const label of map.labels.filter(l=>l.essential&&!map.gazetteer.some(g=>g.placeName===l.name)))assert.ok(labels.includes(R.escape(label.name)));
 assert.ok(!svg.includes('Kahului climate reference'));
 const crop=R.render(map,{...d,zoom:2.5,offsetX:1});
 for(const item of map.gazetteer){const reference=crop.includes(`aria-label="${R.escape(item.code+' '+item.name)}"`);const index=crop.slice(crop.indexOf('aria-label="Maui place index"')).includes(R.escape(item.name));assert.equal(reference,index);}
 const climate=R.render(map,{...d,gazetteer:false,climate:true});
 assert.ok(climate.includes('Kahului climate reference'));
 assert.ok(!climate.includes('Maui place index'));
});

test('named Maui edition uses direct place labels and mapped park areas without atlas numbers',()=>{
 const map=require('../prints/data/maui.json');const d={...R.defaults,city:'maui',size:'8x10',gazetteer:false,climate:true,features:true,roads:'none',townDetail:'essential',labelScale:.8};
 const svg=R.render(map,d);
 for(const name of ['Olowalu','Launiupoko','Māʻalaea Harbor','Polipoli Spring','Waiʻānapanapa'])assert.ok(svg.includes('>'+name+'</text>'),name);
 assert.ok(svg.includes('National Park · 3,055 m'));
 assert.ok(svg.includes('Kahului climate reference'));
 assert.ok(!svg.includes('Maui place index'));
 assert.ok(map.parkAreas.length===5&&map.parkAreas.every(p=>p.points.length>3&&p.points.flat().every(Number.isFinite)));
 const hidden=R.render(map,{...d,features:false});assert.ok(!hidden.includes('mapped area'));assert.ok(!hidden.includes('>Māʻalaea Harbor</text>'));
});

test('seven memories survive export and nearby symbols separate without changing geographic positions',()=>{
 const map=require('../prints/data/maui.json');const markers=Array.from({length:7},(_,i)=>({pos:[-156.38+(i===4?.012:i*.03),20.917+(i===4?.012:0)],label:'Memory '+(i+1),icon:'favorite'}));
 const d=R.normalize({...R.defaults,city:'maui',climate:false,gazetteer:false,size:'8x10',markers});assert.equal(d.markers.length,7);assert.deepEqual(d.markers.map(m=>m.pos),markers.map(m=>m.pos));
 const svg=R.render(map,d);const circles=[...svg.matchAll(/data-memory-number="(\d+)" cx="([\d.]+)" cy="([\d.]+)"/g)];assert.equal(circles.length,7);
 for(let i=0;i<circles.length;i++)for(let j=i+1;j<circles.length;j++)assert.ok(Math.hypot(+circles[i][2]-circles[j][2],+circles[i][3]-circles[j][3])>23);
 for(let i=1;i<=7;i++)assert.ok(svg.includes('Memory '+i));
});

 test('ten illustrated Maui memories export descriptions and a visible summit callout',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),context={window:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../prints/maui-memories.js'),'utf8'),context);
 const markers=JSON.parse(JSON.stringify(context.window.MauiMemories)),map=require('../prints/data/maui.json');
 const d=R.normalize({...R.defaults,city:'maui',size:'8x10',climate:false,gazetteer:false,markers:[...markers,markers[0]]});
 assert.equal(d.markers.length,10);assert.deepEqual(d.markers.map(m=>m.pos),markers.map(m=>m.pos));
 const svg=R.render(map,d);assert.equal((svg.match(/data-memory-number=/g)||[]).length,10);
 for(const m of markers){assert.ok(svg.includes(R.escape(m.label)));assert.ok(svg.includes(R.escape(m.description)));assert.ok(svg.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').includes(R.escape(m.note)));assert.equal(R.normalize({markers:[m]}).markers[0].icon,m.icon);}
 assert.ok(svg.includes('PLACES TO REMEMBER'));assert.ok(!svg.includes('maui-engraving-plate'));assert.equal((svg.match(/data-header-ornament="plumeria"/g)||[]).length,2);assert.equal((svg.match(/data-cartographic-symbol=/g)||[]).length,0);assert.ok(svg.includes('Puʻuʻulaʻula · 10,023 ft'));assert.ok(!R.icons.favorite.includes('2.2 4.5'));
});

test('town labels stay close to their dots and retain the requested Maui communities', () => {
  const maui = require('../prints/data/maui.json');
  const context={window:{}};require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../prints/maui-memories.js'),'utf8'),context);
  const design = {...R.defaults, markers:context.window.MauiMemories, size:'8x10', townDetail:'essential', labelScale:.8, districts:true, features:true, climate:false, gazetteer:false};
  const svg = R.render(maui, design), p = R.projection(maui, R.normalize(design));
  const labels = [...svg.matchAll(/<text data-label-placement="(offshore|inland)" x="([^"]+)" y="([^"]+)"[^>]*>([^<]+)<\/text>/g)];
  const inRing = ([x,y], ring) => { let inside=false; for(let i=0,j=ring.length-1;i<ring.length;j=i++){ const a=ring[i],b=ring[j]; if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside; } return inside; };
  for(const name of ['Lāhainā','Kīhei','Hāna','Nāpili','Kahana','Olowalu','Honokōhau']) {
    assert.ok(labels.find(l=>l[4]===name), name+' should be visible');
  }
  for(const name of ['Wailuku','Kula','Pukalani','Makawao','Spreckelsville','Olinda'])assert.equal(labels.find(l=>l[4]===name)?.[1],'inland');
  for(const name of ['Pāʻia','Kūʻau','Waiheʻe','Waiʻehu','Kahului','Spreckelsville','Mākena','Keālia Pond'])assert.ok(labels.some(l=>l[4]===name),name+' must remain visible with the ten-place collection');
  for(const name of ['Spreckelsville','Makawao']){const label=labels.find(l=>l[4]===name);const pos=p.unproject([+label[2],+label[3]]);assert.ok(maui.landPolygons.some(r=>inRing(pos,r[0])&&!r.slice(1).some(h=>inRing(pos,h))),name+' must be labeled on land');}
  const west=['Kapalua','Nāpili','Kahana','Honokōwai','Kāʻanapali','Lāhainā'].map(name=>labels.find(l=>l[4]===name));
  const lettering=require('../prints/assets/fonts/lettering.js');
  for(const name of [...svg.matchAll(/data-settlement="([^"]+)"/g)].map(m=>m[1])){
    const label=labels.find(l=>l[4]===name);assert.ok(label,name+' must remain visible');
    const size=+label[0].match(/font-size="([^"]+)"/)[1];
    const style=label[0].includes('font-style="italic"')?'italic':label[0].includes('font-weight="600"')?'bold':'regular';
    const b=lettering.bounds(name,size,style,.15),dot=[...svg.matchAll(/data-settlement="([^"]+)" cx="([^"]+)" cy="([^"]+)"/g)].find(m=>m[1]===name);
    const left=+label[2]+b.x,top=+label[3]+b.y,x=+dot[2],y=+dot[3];
    const gap=Math.hypot(Math.max(left-x,0,x-left-b.w),Math.max(top-y,0,y-top-b.h));
    assert.ok(gap<=10,name+' ink must stay within 10 units of its geographic dot: '+gap);
  }
  assert.ok(svg.includes('LAND &amp; OCEAN · 2026 EDITION'));
  for(const label of west){assert.ok(label[0].includes('font-style="normal"'));assert.ok(svg.includes('data-settlement="'+label[4]+'"'));}
});

test('guided Maui layout preserves map crop as places are added and retains separate description and memory',()=>{
 const data=require('../prints/data/maui.json'),base={...R.defaults,city:'maui',size:'8x10',memoryLayout:true,climate:false,gazetteer:false,visitDates:'Our anniversary · 2026'};
 const marker={pos:[-156.4967,20.6313],label:'Molokini',description:'Crescent volcanic islet.',note:'A morning above the reef.',icon:'crater'};
 const one=R.normalize({...base,markers:[marker]}),ten=R.normalize({...base,markers:Array.from({length:10},()=>marker)});
 assert.deepEqual(R.projection(data,one).box,R.projection(data,ten).box);
 assert.equal(one.markers[0].description,marker.description);assert.equal(one.markers[0].note,marker.note);
 const svg=R.render(data,one);assert.ok(svg.includes('Our anniversary · 2026'));assert.ok(svg.includes('Crescent volcanic islet. A morning above the reef.'));
});

test('clean Maui personal atlas retains its index and correctly converted mile scale',()=>{
 const data=require('../prints/data/maui.json'),context={window:{}};require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../prints/maui-memories.js'),'utf8'),context);
 const d=R.normalize({...R.defaults,city:'maui',size:'8x10',theme:'rosewood',memoryLayout:true,labelScale:.8,roads:'none',markers:context.window.MauiMemories});
 const p=R.projection(data,d),key=R.scaleKey(p,'miles');assert.equal(key.meters,key.value*1609.344);
 const svg=R.render(data,d);
 for(const name of ['Molokini','ʻĪao Valley','Oneloa Beach','Paʻiloa Beach','Hoʻokipa Beach'])assert.ok(svg.includes('>'+name+'</text>'),name);
 assert.ok(!svg.includes('>Paukūkalo</text>'));assert.ok(svg.includes('Scale of Miles'));assert.ok(!svg.includes('Scale of Kilometres'));
 assert.ok(svg.includes('Molokini decorative coastal waterlines'));assert.ok(!svg.includes('Molokini enlarged shoreline detail'));assert.ok(!svg.includes('RELIEF · LAND & SEA'));
 assert.ok(!/data-label-placement[^>]*>Kapalua Bay<\/text>/.test(svg));assert.ok(!/data-label-placement[^>]*>ʻĪao Valley<\/text>/.test(svg));assert.ok(svg.includes('Engraved north compass'));assert.ok(R.themes.moss&&R.themes.rosewood);
});

test('fixed retail prices override legacy floors and include US delivery',async()=>{
 const rows=new Map();
 const testEnv={PRINTS_MODE:'sandbox',PRINTS_ORIGIN:'https://example.com',PRODIGI_API_KEY:'test',STRIPE_SECRET_KEY:'sk_test_test',PRINTS_STRIPE_WEBHOOK_SECRET:'whsec_test',SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test',PRINTS_RETAIL_8X10:'39'};
 const service=Commerce.createService({env:testEnv,fetcher:async()=>({ok:true,json:async()=>({quotes:[quote]})})});
 const price=await service.quote('8x10','US');assert.equal(price.item,4900);assert.equal(price.shipping,0);assert.equal(price.total,4900);
});

test('digital orders unlock only after matching payment and never reach the printer',async()=>{
 const h=harness(),id='6b542e91-77cb-4a62-b219-444a67457ac3';
 const checkout=await h.service.checkout({design:{...R.defaults,deliveryFormat:'digital'},country:'US',requestId:id,proofApproved:true});
 assert.equal(h.rows.get(id).total,1500);assert.equal(h.rows.get(id).shipping_total,0);
 await assert.rejects(h.service.download({id,token:checkout.token}),/not ready/);
 const session={id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:1500};
 await assert.rejects(h.service.fulfill({...session,amount_subtotal:1}),/does not match/);
 await h.service.fulfill(session);assert.deepEqual(await h.service.fulfill(session),{duplicate:true});
 assert.ok((await h.service.download({id,token:checkout.token})).url);
 await assert.rejects(h.service.download({id,token:'a'.repeat(64)}),/not found/);
 assert.equal(h.calls.filter(c=>c.url).length,0);
});
test('framed checkout quotes and submits the selected frame SKU and color',async()=>{
 const h=harness(),id='6b542e91-77cb-4a62-b219-444a67457ac4';
 await h.service.checkout({design:{...R.defaults,size:'8x10',deliveryFormat:'framed',frameColor:'natural'},country:'US',requestId:id,proofApproved:true});
 const order=h.rows.get(id);assert.equal(order.sku,'GLOBAL-CFP-8X10');assert.equal(order.item_total,9500);
 await h.service.fulfill({id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:order.total,shipping_details:{name:'Test',address:{line1:'Test',city:'Test',country:'US',postal_code:'12345'}}});
 const payload=h.calls.find(c=>c.url?.endsWith('/orders')).body;assert.deepEqual(payload.items[0].attributes,{color:'natural'});assert.equal(payload.items[0].sku,order.sku);
});

test('physical receipt failure retries email without placing another supplier order',async()=>{let attempts=0;const h=harness({sendReceipt:async r=>{assert.equal(r.physical,true);if(++attempts===1)throw Error('mail timeout');}}),id='6b542e91-77cb-4a62-b219-444a67457ad3';await h.service.checkout({design:R.defaults,country:'US',requestId:id,proofApproved:true});const session={id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:6900,customer_details:{email:'buyer@example.com'},shipping_details:{name:'Test buyer',address:{line1:'Test delivery',city:'Test city',country:'US',postal_code:'12345'}}};await assert.rejects(h.service.fulfill(session),/mail timeout/);assert.equal(h.rows.get(id).status,'submitted');await h.service.fulfill(session);assert.equal(attempts,2);assert.equal(h.calls.filter(c=>c.url?.endsWith('/orders')).length,1);});

test('refunded and disputed digital orders cannot download artwork',async()=>{for(const charge of [{refunded:true},{amount_refunded:1},{disputed:true}]){const h=harness({charge}),id='6b542e91-77cb-4a62-b219-444a67457ad4';const c=await h.service.checkout({design:{...R.defaults,deliveryFormat:'digital'},country:'US',requestId:id,proofApproved:true});await h.service.fulfill({id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:1500});await assert.rejects(h.service.download({id,token:c.token}),/not eligible/);}});

test('MAHALO20 discounts artwork only and rejects unknown codes', async () => {
  const h=harness();
  const full=await h.service.quote('12x16','US');
  const discounted=await h.service.quote('12x16','US','print','brown',' mahalo20 ');
  assert.equal(discounted.item,5520);
  assert.equal(discounted.discount,1380);
  assert.equal(discounted.total,5520);
  assert.equal(discounted.shipping,full.shipping);
  assert.equal(discounted.supplierCost,full.supplierCost);
  assert.equal(discounted.coupon,'MAHALO20');
  assert.equal((await h.service.quote('12x16','US','digital','brown','MAHALO20')).total,1200);
  await assert.rejects(h.service.quote('12x16','US','print','brown','FREE'),/not valid/);
  assert.throws(()=>Commerce.applyCoupon(full,{code:'MAHALO20'}),/valid coupon/);
});
test('MAHALO20 checkout stores the discounted amount and fulfills the matching payment', async () => {
  const h=harness(),id='6b542e91-77cb-4a62-b219-444a67457acf';
  await h.service.checkout({design:R.defaults,country:'US',requestId:id,proofApproved:true,coupon:'MAHALO20',discount:99999});
  const order=h.rows.get(id),config=h.calls.find(c=>c.config).config;
  assert.equal(order.total,5520);
  assert.equal(config.line_items[0].price_data.unit_amount,5520);
  assert.equal(config.line_items.length,1);
  assert.equal(config.metadata.coupon_code,'MAHALO20');
  assert.equal(config.metadata.discount_cents,'1380');
  const session={id:'cs_test_print',metadata:config.metadata,payment_status:'paid',currency:'usd',amount_subtotal:5520,shipping_details:{name:'Test buyer',address:{line1:'Test delivery',city:'Test city',country:'US',postal_code:'12345'}}};
  await h.service.fulfill(session);
  assert.equal(order.status,'submitted');
  assert.throws(()=>Commerce.fulfillmentPayload(order,{...session,amount_subtotal:1},'https://example.com'),/does not match/);
});

test('cotton paper survives checkout and fulfillment with the stated size surcharge',async()=>{
 for(const [size,surcharge] of Object.entries({'8x10':1000,'12x16':1500,'18x24':2000})){
  const h=harness(),id='6b542e91-77cb-4a62-b219-444a67457ae1';
  const standard=await h.service.quote(size,'US');
  const cotton=await h.service.quote(size,'US','print','brown',undefined,'cotton');
  assert.equal(cotton.item-standard.item,surcharge);
  const discounted=await h.service.quote(size,'US','print','brown','MAHALO20','cotton');
  assert.equal(discounted.item,Math.round(cotton.item*.8));
  await h.service.checkout({design:{...R.defaults,size,paperType:'cotton'},country:'US',requestId:id,proofApproved:true});
  const order=h.rows.get(id);assert.equal(order.design.paperType,'cotton');assert.equal(order.sku,'GLOBAL-HPR-'+size.toUpperCase());assert.equal(order.item_total,cotton.item);
  await h.service.fulfill({id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:order.total,shipping_details:{name:'Test',address:{line1:'Test',city:'Test',country:'US',postal_code:'12345'}}});
  assert.equal(h.calls.find(c=>c.url?.endsWith('/orders')).body.items[0].sku,order.sku);
 }
 assert.throws(()=>Commerce.product('8x10','US','framed','brown','cotton'),/unframed/);
 assert.throws(()=>Commerce.product('8x10','US','print','brown','unknown'),/unframed/);
 assert.equal(R.normalize(R.defaults).paperType,'fine-art');
});

test('island headers separate edition year from trip dates and fill an undated atlas',()=>{
 const map=require('../prints/data/maui.json'),base={...R.defaults,city:'maui',title:'MAUI',texture:false,roads:'none',tripStart:'2025-07-01',tripEnd:'2025-07-10'};
 const standalone=R.render(map,{...base,legend:false});
 assert.ok(standalone.includes('Aloha ʻĀina'));assert.ok(standalone.includes('Land &amp; Ocean'));assert.ok(!standalone.includes('July 1–10, 2025'));
 assert.ok(standalone.includes('data-cartographic-scale="graduated"'));
 const personal=R.render(map,{...base,legend:true,tripStart:'',tripEnd:'',visitDates:''});
 assert.ok(personal.includes('A Geography of Memories'));
});

test('physical purchases include the saved digital artwork, including supplier delays',async()=>{
 for(const failSupplier of [false,true]){
  const h=harness({failSupplier}),id='6b542e91-77cb-4a62-b219-444a67457ae1';
  const c=await h.service.checkout({design:{...R.defaults,deliveryFormat:'print'},country:'US',requestId:id,proofApproved:true});
  await assert.rejects(h.service.download({id,token:c.token}),/not ready/);
  const row=h.rows.get(id),session={id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:row.total,shipping_details:{name:'Test',address:{line1:'Test',city:'Test',country:'US',postal_code:'12345'}}};
  if(failSupplier)await assert.rejects(h.service.fulfill(session),/timeout/);else await h.service.fulfill(session);
  assert.equal(row.asset_path,id+'/artwork.png');assert.ok(h.uploads.has(row.asset_path));
  assert.ok((await h.service.download({id,token:c.token})).url);
  assert.equal(h.rasterized,1,'download reuses the exact saved production artwork');
  await assert.rejects(h.service.download({id,token:'a'.repeat(64)}),/not found/);
 }
});
test('physical artwork downloads remain blocked after refunds or disputes',async()=>{
 for(const charge of [{refunded:true},{amount_refunded:1},{disputed:true}]){
  const h=harness({charge}),id='6b542e91-77cb-4a62-b219-444a67457ae2';
  const c=await h.service.checkout({design:{...R.defaults,deliveryFormat:'framed'},country:'US',requestId:id,proofApproved:true});
  const row=h.rows.get(id);row.status='submitted';h.uploads.add(row.asset_path);
  await assert.rejects(h.service.download({id,token:c.token}),/not eligible/);
 }
});

test('live ordering availability defaults to Maui and keeps sandbox catalogs testable',()=>{
 const live=Commerce.createService({env:{...env,PRINTS_MODE:'live',STRIPE_SECRET_KEY:'sk_live_test',PRINTS_ORIGIN:'https://www.pathfindr.world'}});
 assert.doesNotThrow(()=>live.assertAvailable('maui'));
 for(const city of ['oahu','custom',undefined,'Maui'])assert.throws(()=>live.assertAvailable(city),e=>e.status===503);
 assert.doesNotThrow(()=>Commerce.createService({env}).assertAvailable('oahu'));
 const expanded=Commerce.createService({env:{...env,PRINTS_MODE:'live',STRIPE_SECRET_KEY:'sk_live_test',PRINTS_ORIGIN:'https://www.pathfindr.world',PRINTS_LIVE_CITIES:'maui,oahu'}});
 assert.doesNotThrow(()=>expanded.assertAvailable('oahu'));
});

test('approved edition prices cover every size, cotton, and international shipping',async()=>{
 const h=harness();
 for(const [size,base,upgrade] of [['8x10',4900,1000],['12x16',6900,1500],['18x24',8900,2000]]){
  for(const edition of ['map','atlas']){
   for(const paper of ['fine-art','cotton']){
    const expected=base+(edition==='atlas'?1000:0)+(paper==='cotton'?upgrade:0);
    const us=await h.service.quote(size,'US','print','brown',undefined,paper,edition);
    assert.equal(us.total,expected);assert.equal(us.shipping,0);
    const international=await h.service.quote(size,'CA','print','brown',undefined,paper,edition);
    assert.equal(international.item,expected);assert.equal(international.shipping,632);
   }
  }
 }
 assert.equal((await h.service.quote('8x10','US','digital','brown',undefined,'fine-art','atlas')).total,2400);
 await assert.rejects(h.service.quote('8x10','US','digital','brown',undefined,'fine-art','fake'),/edition/);
});
test('checkout derives atlas price from artwork even if client claims standalone',async()=>{
 const h=harness(),id='6b542e91-77cb-4a62-b219-444a67457af1';
 await h.service.checkout({design:{...R.defaults,memoryLayout:true,legend:true,deliveryFormat:'digital'},edition:'map',country:'US',requestId:id,proofApproved:true});
 assert.equal(h.rows.get(id).total,2400);
});
test('supplier costs above discounted retail fail closed',async()=>{
 const service=Commerce.createService({env,fetcher:async()=>({ok:true,json:async()=>({quotes:[{...quote,costSummary:{items:{amount:'35',currency:'USD'},shipping:{amount:'10',currency:'USD'}}}]})})});
 await assert.rejects(service.quote('8x10','US','print','brown','MAHALO20'),/unavailable/);
});

test('BESTPARENTS charges supplier print and shipping cost across physical finishes',async()=>{
 const h=harness();
 for(const country of ['US','GB'])for(const [format,paper]of [['print','fine-art'],['print','cotton'],['framed','fine-art']])for(const edition of ['map','atlas']){
  const q=await h.service.quote('12x16',country,format,'brown',' bestparents ',paper,edition);
  assert.equal(q.total,q.supplierCost);assert.equal(q.item+q.shipping,q.total);assert.ok(q.item>0);assert.equal(q.coupon,'BESTPARENTS');
 }
 await assert.rejects(h.service.quote('12x16','US','digital','brown','BESTPARENTS'),/physical prints only/);
});
test('BESTPARENTS checkout keeps full supplier funding and validates paid amount',async()=>{
 const h=harness(),id='6b542e91-77cb-4a62-b219-444a67457ade';
 await h.service.checkout({design:R.defaults,country:'US',requestId:id,proofApproved:true,coupon:'BESTPARENTS'});
 const order=h.rows.get(id),config=h.calls.find(c=>c.config).config;
 assert.equal(order.total,order.supplier_budget);assert.equal(config.line_items[0].price_data.unit_amount,order.total);assert.equal(config.metadata.coupon_code,'BESTPARENTS');
 const session={id:'cs_test_print',metadata:config.metadata,payment_status:'paid',currency:'usd',amount_subtotal:order.total,shipping_details:{name:'Test buyer',address:{line1:'Test delivery',city:'Test city',country:'US',postal_code:'12345'}}};
 await h.service.fulfill(session);assert.equal(order.status,'submitted');
 assert.throws(()=>Commerce.fulfillmentPayload(order,{...session,amount_subtotal:1},'https://example.com'),/does not match/);
});

test('paid physical orders wait for review; approval is private, explicit and replay-safe',async()=>{
 const receipts=[],alerts=[];const h=harness({reviewRequired:true,sendReceipt:async v=>receipts.push(v),sendReview:async v=>alerts.push(v)}),id='6b542e91-77cb-4a62-b219-444a67457aec';
 const checkout=await h.service.checkout({design:R.defaults,country:'US',requestId:id,proofApproved:true});
 const session={id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:6900,amount_total:6900,customer_details:{email:'buyer@example.com'},shipping_details:{name:'Test',address:{line1:'One Road',city:'Town',country:'US',postal_code:'12345'}}};h.setSession(session);
 assert.deepEqual(await h.service.fulfill(session),{awaitingReview:true});assert.equal(h.rows.get(id).status,'paid');assert.equal(h.calls.filter(c=>c.url?.endsWith('/orders')).length,0);assert.equal(receipts[0].waiting,true);assert.equal(alerts.length,1);
 await h.service.fulfill(session);assert.equal(receipts.length,1);assert.equal(alerts.length,1);
 assert.equal((await h.service.download({id,token:checkout.token})).url,'https://example.supabase.co/private-art.png');
 const key=new URLSearchParams(new URL(alerts[0].url).hash.slice(1)).get('key');
 await assert.rejects(h.service.reviewOrder({id,key:checkout.token,action:'approve',confirmed:true}),/Invalid order link/);
 await assert.rejects(h.service.reviewOrder({id,key,action:'approve'}),/Confirm/);
 assert.equal((await h.service.reviewOrder({id,key,action:'load'})).submitted,false);assert.equal(h.calls.filter(c=>c.url?.endsWith('/orders')).length,0);
 await h.service.reviewOrder({id,key,action:'approve',confirmed:true});assert.equal(h.rows.get(id).status,'submitted');assert.equal(h.rasterized,1);
 await h.service.reviewOrder({id,key,action:'approve',confirmed:true});assert.equal(h.calls.filter(c=>c.url?.endsWith('/orders')).length,1);assert.equal(receipts.length,1);
 assert.ok(h.calls.find(c=>c.url?.endsWith('/orders')).body.callbackUrl.includes('/api/print-shipping?'));
});
test('shipping callbacks verify supplier shipment and send each notice once',async()=>{
 const alerts=[],sent=[];const h=harness({reviewRequired:true,sendReceipt:async()=>{},sendReview:async v=>alerts.push(v),sendShipping:async v=>sent.push(v),shipments:[{id:'shipment1',status:'Shipped',tracking:{url:'https://carrier.example/track',number:'123'}}]}),id='6b542e91-77cb-4a62-b219-444a67457aed';
 await h.service.checkout({design:R.defaults,country:'US',requestId:id,proofApproved:true});const session={id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:6900,amount_total:6900,customer_details:{email:'buyer@example.com'},shipping_details:{name:'Test',address:{line1:'One Road',city:'Town',country:'US',postal_code:'12345'}}};h.setSession(session);await h.service.fulfill(session);
 const key=new URLSearchParams(new URL(alerts[0].url).hash.slice(1)).get('key');await h.service.reviewOrder({id,key,action:'approve',confirmed:true});const callback=new URL(h.calls.find(c=>c.url?.endsWith('/orders')).body.callbackUrl);const input={id,key:callback.searchParams.get('key')};
 await assert.rejects(h.service.shipment({id,key}),/Invalid order link/);
 await h.service.shipment(input);await h.service.shipment(input);assert.equal(sent.length,1);assert.equal(sent[0].tracking,'https://carrier.example/track');
});

 test('AQUAADVENTURE discounts all artwork formats by 25 percent and preserves shipping', async()=>{
 const h=harness();for(const format of ['digital','print','framed']){const full=await h.service.quote('12x16','US',format);const q=await h.service.quote('12x16','US',format,'brown',' aquaadventure ');assert.equal(q.discount,Math.round(full.item*.25));assert.equal(q.total,full.total-q.discount);assert.equal(q.shipping,full.shipping);assert.equal(q.supplierCost,full.supplierCost);assert.equal(q.coupon,'AQUAADVENTURE');}
 const id='6b542e91-77cb-4a62-b219-444a67457aee';await h.service.checkout({design:R.defaults,country:'US',requestId:id,proofApproved:true,coupon:'AQUAADVENTURE'});const config=h.calls.find(c=>c.config).config;assert.equal(config.metadata.coupon_code,'AQUAADVENTURE');assert.equal(config.line_items[0].price_data.unit_amount,5175);
 });

test('customer UX: cancelled checkout preserves the edition and named draft',async()=>{
 for(const memoryLayout of [true,false]){
  const h=harness(),id='7b542e91-77cb-4a62-b219-444a67457aea',draftId='8b542e91-77cb-4a62-b219-444a67457aea';
  await h.service.checkout({design:{...R.defaults,city:'maui',memoryLayout},country:'US',requestId:id,draftId,proofApproved:true});
  const url=new URL(h.calls.find(c=>c.config).config.cancel_url);
  assert.equal(url.searchParams.get('product'),memoryLayout?'atlas':'map');assert.equal(url.searchParams.get('draft'),draftId);assert.equal(url.searchParams.get('checkout'),'cancelled');
 }
});
test('customer UX: private order summary and safe carrier tracking are returned without personal memories',async()=>{
 const h=harness({shipments:[{status:'Shipped',tracking:{url:'https://carrier.example/parcel',number:'parcel-1'}},{status:'Shipped',tracking:{url:'javascript:alert(1)'}}]}),id='7b542e91-77cb-4a62-b219-444a67457aeb';
 const c=await h.service.checkout({design:{...R.defaults,deliveryFormat:'framed',frameColor:'natural',theme:'coastal'},country:'US',requestId:id,proofApproved:true});
 Object.assign(h.rows.get(id),{status:'submitted',prodigi_order_id:'ord_test'});
 const result=await h.service.status({id,token:c.token});assert.equal(result.summary.frame,'natural');assert.equal(result.summary.palette,'Coastal');assert.equal(result.tracking[0].url,'https://carrier.example/parcel');assert.equal(result.tracking[1].url,null);assert.equal(result.summary.markers,undefined);assert.match(result.message,/shipped/);
 await assert.rejects(h.service.status({id,token:'f'.repeat(64)}),/not found/);
});
test('customer UX: artwork preview and Stripe receipt require a verified non-refunded payment',async()=>{
 for(const refunded of [false,true]){
  const h=harness({charge:{paid:true,refunded,receipt_url:'https://pay.stripe.com/receipts/test'}}),id='7b542e91-77cb-4a62-b219-444a67457aec';
  const c=await h.service.checkout({design:{...R.defaults,deliveryFormat:'digital'},country:'US',requestId:id,proofApproved:true});
  Object.assign(h.rows.get(id),{mode:'live',status:'submitted'});h.uploads.add(h.rows.get(id).asset_path);h.setSession({livemode:true,payment_status:'paid',client_reference_id:id,metadata:{print_order_id:id},amount_total:1500,currency:'usd'});
  const result=await h.service.status({id,token:c.token});assert.equal(Boolean(result.artworkUrl),!refunded);assert.equal(Boolean(result.receiptUrl),!refunded);
 }
});

test('canvas retains supplier shipping and uses the canvas SKU, solid palette wrap and JPEG artwork',async()=>{
 for(const size of Object.keys(Commerce.catalog||R.sizes)){
  const h=harness(),id=crypto.randomUUID();
  const design={...R.defaults,city:'maui',size,deliveryFormat:'canvas',memoryLayout:true,legend:true};
  await h.service.checkout({design,country:'US',requestId:id,proofApproved:true});
  const order=h.rows.get(id),config=h.calls.find(c=>c.config).config;
  assert.equal(order.sku,'GLOBAL-CAN-'+size.toUpperCase());assert.match(order.asset_path,/artwork\.jpg$/);
  assert.equal(order.item_total,2800);assert.equal(order.shipping_total,632);
  assert.match(config.line_items[0].price_data.product_data.name,/Wrapped canvas/);
  assert.match(config.line_items[0].price_data.product_data.description,/Solid palette-colored edges/);
  const quoteCall=h.calls.find(c=>c.url?.endsWith('/quotes'));
  assert.deepEqual(quoteCall.body.items[0].attributes,{wrap:'ImageWrap'});
  const session={id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:order.total,shipping_details:{name:'Canvas sample',address:{line1:'Test delivery',city:'Test city',country:'US',postal_code:'12345'}}};
  await h.service.fulfill(session);
  const item=h.calls.find(c=>c.url?.endsWith('/orders')).body.items[0];
  assert.equal(item.sku,order.sku);assert.deepEqual(item.attributes,{wrap:'ImageWrap'});
 }
});
test('canvas checkout stays closed in live mode until independently enabled',async()=>{
 const h=harness({envOverrides:{PRINTS_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',PRINTS_ALLOW_LIVE_ORDERS:'true',PRINTS_ALLOW_CANVAS_ORDERS:'false'}});
 await assert.rejects(h.service.checkout({design:{...R.defaults,city:'maui',deliveryFormat:'canvas'},country:'US',requestId:crypto.randomUUID(),proofApproved:true}),/canvas sample verification/);
 assert.equal(h.rows.size,0);assert.equal(h.calls.length,0);
});
test('canvas normalization, supported sizes and supplier attributes are independent of frame color',()=>{
 for(const size of Object.keys(R.sizes)){
  assert.equal(R.normalize({...R.defaults,size,deliveryFormat:'canvas'}).deliveryFormat,'canvas');
  const p=Commerce.product(size,'US','canvas','natural');assert.equal(p.mime,'image/jpeg');assert.deepEqual(p.attributes,{wrap:'ImageWrap'});
  assert.throws(()=>Commerce.product(size,'US','canvas','natural','cotton'),/Cotton rag/);
 }
});

test('live physical payments always require owner approval even if the optional review flag is false',async()=>{
 const alerts=[],receipts=[];
 const h=harness({reviewRequired:false,sendReceipt:async r=>receipts.push(r),sendReview:async r=>alerts.push(r),envOverrides:{PRINTS_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fixture',PRINTS_ALLOW_LIVE_ORDERS:'true',PRINTS_LIVE_CITIES:'miami'}});
 const id='8b542e91-77cb-4a62-b219-444a67457aec';
 await h.service.checkout({design:R.defaults,country:'US',requestId:id,proofApproved:true});
 const order=h.rows.get(id),session={id:'cs_test_print',metadata:{product_type:'pathfindr_print',print_order_id:id},payment_status:'paid',currency:'usd',amount_subtotal:order.total,amount_total:order.total,customer_details:{email:'buyer@example.com'},shipping_details:{name:'Test buyer',address:{line1:'Test delivery',city:'Test city',country:'US',postal_code:'12345'}}};
 h.setSession(session);
 assert.deepEqual(await h.service.fulfill(session),{awaitingReview:true});
 assert.equal(order.status,'paid');assert.equal(order.prodigi_order_id,undefined);
 assert.equal(h.calls.filter(c=>c.url?.endsWith('/orders')).length,0);
 assert.equal(alerts.length,1);assert.equal(receipts[0].waiting,true);
});
