const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Tracking=require('../prints/server/tracking.cjs');

test('campaign event sanitizer bounds identifiers and engagement values',()=>{
 const clean=Tracking.sanitizeEvent({event:'engagement',campaign:'mahalo20_launch',cid:'cust_123',coupon:'mahalo20',duration_ms:1234.7,scroll_depth:88.8,path:'/prints/?code=MAHALO20',params:{utm_source:'maui_underwater_photo'}});
 assert.equal(clean.event,'engagement');
 assert.equal(clean.campaign,'mahalo20_launch');
 assert.equal(clean.cid,'cust_123');
 assert.equal(clean.coupon,'MAHALO20');
 assert.equal(clean.duration_ms,1235);
 assert.equal(clean.scroll_depth,89);
 assert.equal(Tracking.sanitizeEvent({event:'unknown'}),null);
 assert.equal(Tracking.sanitizeEvent({event:'click',campaign:'<script>'}).campaign,null);
 assert.equal(Tracking.sanitizeEvent({event:'engagement',duration_ms:1000*60*60*7}).duration_ms,null);
});

test('track-click fails open, rejects off-site destinations and redirects to prints',async()=>{
 const original={SUPABASE_URL:process.env.SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY:process.env.SUPABASE_SERVICE_ROLE_KEY,PRINTS_ORIGIN:process.env.PRINTS_ORIGIN};
 delete process.env.SUPABASE_URL;delete process.env.SUPABASE_SERVICE_ROLE_KEY;process.env.PRINTS_ORIGIN='https://www.pathfindr.world';
 const handler=require('../api/track.js');
 const res={headers:{},setHeader(k,v){this.headers[k]=v;},end(){this.ended=true;}};
 await handler({url:'/api/track-click?campaign=mahalo20_launch&link=main_cta&cid=cust_1&to=https%3A%2F%2Fevil.example%2F',headers:{host:'www.pathfindr.world'},socket:{}},res);
 assert.equal(res.statusCode,302);
 assert.equal(res.headers.Location,'https://www.pathfindr.world/prints/');
 const openRes={headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=body;this.ended=true;}};
 await handler({url:'/api/track-open?campaign=mahalo20_launch&cid=cust_1',headers:{host:'www.pathfindr.world'},socket:{}},openRes);
 assert.equal(openRes.statusCode,200);
 assert.equal(openRes.headers['Content-Type'],'image/gif');
 assert.ok(Buffer.isBuffer(openRes.body)&&openRes.body.length>0);
 for(const [key,value]of Object.entries(original))if(value===undefined)delete process.env[key];else process.env[key]=value;
});

function runCampaign(url='https://www.pathfindr.world/prints/?utm_source=maui_underwater_photo&utm_medium=email&utm_campaign=mahalo20_launch&utm_content=main_cta&code=MAHALO20&cid=cust_1'){
 const store=new Map(),beacons=[],listeners={};
 const storage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
 const anchors=[
  {href:'/prints/islands',textContent:'Create your map now',addEventListener(type,fn){this.click=fn;},getAttribute(){return this.href;}},
  {href:'/prints/builder?island=maui&product=atlas',textContent:'Builder',addEventListener(type,fn){this.click=fn;},getAttribute(){return this.href;}}
 ];
 for(const a of anchors)Object.defineProperty(a,'pathname',{get(){return new URL(a.href,'https://www.pathfindr.world').pathname;}});
 const document={documentElement:{scrollHeight:2000},visibilityState:'visible',querySelectorAll:()=>anchors,addEventListener(type,fn){listeners[type]=fn;}};
 const BlobMock=class{constructor(parts){this.text=parts.join('');}};
 const context={URL,URLSearchParams,Blob:BlobMock,performance:{now:()=>1000},innerHeight:1000,scrollY:250,location:new URL(url),sessionStorage:storage,navigator:{sendBeacon:(path,body)=>{beacons.push({path,body});return true;}},document,addEventListener(type,fn){listeners[type]=fn;}};
 context.window=context;
 vm.runInNewContext(fs.readFileSync('prints/campaign.js','utf8'),context);
 listeners.DOMContentLoaded();
 return{context,anchors,beacons,store,listeners};
}

test('campaign script preserves coupon and emits first-party funnel events',()=>{
 const b=runCampaign();
 assert.equal(b.context.PrintCampaign.coupon(),'MAHALO20');
 assert.equal(b.anchors[0].href,'/prints/islands?utm_source=maui_underwater_photo&utm_medium=email&utm_campaign=mahalo20_launch&utm_content=main_cta&cid=cust_1&code=MAHALO20');
 b.anchors[0].click();
 b.context.PrintCampaign.send('coupon_applied',{coupon:'MAHALO20'});
 b.listeners.scroll();
 b.listeners.pagehide();
 const bodies=b.beacons.map(x=>JSON.parse(x.body.text));
 assert.ok(bodies.some(x=>x.event==='page_view'));
 assert.ok(bodies.some(x=>x.event==='start_custom_map'));
 assert.ok(bodies.some(x=>x.event==='coupon_applied'&&x.coupon==='MAHALO20'));
  assert.ok(bodies.some(x=>x.event==='engagement'&&x.scroll_depth>=25));
});

test('campaign script counts an untagged storefront page view without funnel events',()=>{
 const b=runCampaign('https://www.pathfindr.world/prints/');
 const bodies=b.beacons.map(x=>JSON.parse(x.body.text));
 assert.deepEqual(bodies.map(x=>x.event),['page_view']);
 assert.equal(bodies[0].path,'/prints/');
});
