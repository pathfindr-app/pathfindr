const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const R=require('../prints/render.js'),Destination=require('../prints/ad-destination.js'),Commerce=require('../prints/server/commerce.cjs');
test('ad destinations accept catalog selections and reject injected or unknown choices',()=>{
 assert.deepEqual(Destination.selection('?theme=moss&size=18x24&format=framed&frame=natural',R),{theme:'moss',size:'18x24',deliveryFormat:'framed',frameColor:'natural'});
 assert.deepEqual(Destination.selection('?theme=__proto__&size=huge&format=free&frame=gold&dedication=secret',R),{});
});
function browser({consent=null,gpc=false,url='https://www.pathfindr.world/prints/builder?island=maui&product=atlas&utm_source=meta&utm_campaign=abc'}={}){
 const store=new Map(consent?[['pathfindr-ads-consent-v1',consent]]:[]),nodes=new Map(),scripts=[];
 const element=tag=>({tag,children:[],style:{},setAttribute(){},append(...children){this.children.push(...children);for(const c of children)if(c.id)nodes.set(c.id,c);},remove(){nodes.delete(this.id);}});
 const storage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};let location=new URL(url);
 const document={body:element('body'),head:{append:s=>scripts.push(s)},createElement:element,getElementById:id=>nodes.get(id)};
 const context={URL,URLSearchParams,document,navigator:{globalPrivacyControl:gpc},localStorage:storage,sessionStorage:storage,location,history:{replaceState(_,__,path){location=new URL(path,location);context.location=location;}}};context.window=context;
 vm.runInNewContext(fs.readFileSync('prints/ads.js','utf8'),context);
 return{context,scripts,store,nodes,allow(){nodes.get('print-ads-choice').children.find(c=>c.textContent==='Allow').onclick();},decline(){nodes.get('print-ads-choice').children.find(c=>c.textContent==='Decline').onclick();}};
}
test('no Meta script before opt-in; GPC and saved decline prevent tracking',()=>{
 for(const opts of [{},{consent:'no'},{consent:'yes',gpc:true}]){const b=browser(opts);b.context.PrintAds.product('maui','atlas');assert.equal(b.scripts.length,0);assert.equal(b.context.fbq,undefined);}
 const b=browser();b.decline();assert.equal(b.store.get('pathfindr-ads-consent-v1'),'no');assert.equal(b.scripts.length,0);
});
test('opt-in emits catalog events, scrubs URL, preserves bounded attribution and deduplicates purchases',()=>{
 const b=browser();b.context.PrintAds.product('maui','atlas');b.allow();assert.equal(b.scripts.length,1);assert.equal(b.context.location.search,'?island=maui&product=atlas');
 assert.equal(b.context.PrintAds.attribution().utm_campaign,'abc');b.context.PrintAds.checkout();
 const p={eventId:'print_'+'a'.repeat(32),value:180.90,currency:'USD',content_ids:['maui_atlas']};b.context.PrintAds.purchase(p);b.context.PrintAds.purchase(p);
 const calls=b.context.fbq.queue.map(args=>Array.from(args));assert.equal(calls.filter(c=>c[1]==='Purchase').length,1);assert.ok(calls.some(c=>c[1]==='ViewContent'));assert.ok(calls.some(c=>c[1]==='InitiateCheckout'));
 assert.ok(!JSON.stringify(calls).includes('utm_'));
});
test('receipt bearer query prevents any third-party load even with consent',()=>{
 const b=browser({consent:'yes',url:'https://www.pathfindr.world/prints/receipt?id=x&token=secret'});assert.equal(b.scripts.length,0);
});
test('server only exposes purchase for matching paid live Stripe transaction, never sandbox/refund/unpaid',async()=>{
 const id='6b542e91-77cb-4a62-b219-444a67457ac1',token='b'.repeat(64),row={id,token_hash:Commerce.hash(token),mode:'live',status:'submitted',stripe_session_id:'cs_live_test',design:{city:'maui',memoryLayout:true,deliveryFormat:'digital'}};
 let payment={livemode:true,payment_status:'paid',client_reference_id:id,metadata:{print_order_id:id},amount_total:18090,currency:'usd',payment_intent:{latest_charge:{paid:true,refunded:false,disputed:false,amount_refunded:0}}};
 const db={from(){const filters=[];return{select(){return this;},eq(k,v){filters.push([k,v]);return this;},async single(){return{data:filters.every(([k,v])=>row[k]===v)?row:null};}};}};
 const env={PRINTS_MODE:'live',PRINTS_ORIGIN:'https://www.pathfindr.world',PRODIGI_API_KEY:'fake',STRIPE_SECRET_KEY:'sk_live_fake',PRINTS_STRIPE_WEBHOOK_SECRET:'fake',SUPABASE_URL:'https://example.com',SUPABASE_SERVICE_ROLE_KEY:'fake'};
 const svc=Commerce.createService({env,db,stripe:{checkout:{sessions:{retrieve:async()=>payment}}}});
 const valid=await svc.status({id,token});assert.equal(valid.purchase.value,180.9);assert.equal(valid.purchase.currency,'USD');assert.match(valid.purchase.eventId,/^print_[a-f0-9]{32}$/);assert.ok(!JSON.stringify(valid.purchase).includes(token));
 await assert.rejects(()=>svc.status({id,token:'c'.repeat(64)}),/not found/);
 for(const changes of [{payment_status:'unpaid'},{livemode:false},{client_reference_id:'other'},{amount_total:0},{currency:'eur'},{payment_intent:{latest_charge:{paid:true,refunded:true}}},{payment_intent:{latest_charge:{paid:true,disputed:true}}},{payment_intent:{latest_charge:{paid:true,amount_refunded:100}}}]){const original=payment;payment={...payment,...changes};assert.equal((await svc.status({id,token})).purchase,null);payment=original;}
 row.mode='sandbox';assert.equal((await svc.status({id,token})).purchase,null);
});
test('authentication callbacks remain untouched and never load Meta',()=>{
 for(const suffix of ['?code=secret','#access_token=secret&refresh_token=also-secret','?access_token=secret']){
  const url='https://www.pathfindr.world/prints/builder'+suffix,b=browser({consent:'yes',url});assert.equal(b.context.location.href,url);assert.equal(b.scripts.length,0);
 }
});
test('valid Meta click id is retained only on consented safe pages; malformed id is removed',()=>{
 let b=browser({consent:'yes',url:'https://www.pathfindr.world/prints/builder?island=maui&fbclid=abc_DEF-123'});assert.equal(b.context.location.search,'?island=maui&fbclid=abc_DEF-123');
 b=browser({consent:'yes',url:'https://www.pathfindr.world/prints/builder?island=maui&fbclid=%3Cbad%3E'});assert.equal(b.context.location.search,'?island=maui');
});
