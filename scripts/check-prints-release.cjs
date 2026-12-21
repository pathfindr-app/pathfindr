'use strict';
// Run against the staged server or deployment before and after production promotion.
const origin=process.argv[2]||'https://www.pathfindr.world';
async function request(path){if(process.env.PATHFINDR_RELEASE_BYPASS_FILE&&new URL(origin).hostname.endsWith('.vercel.app'))return fetch(origin+path,{redirect:'manual',headers:{'x-vercel-protection-bypass':require('node:fs').readFileSync(process.env.PATHFINDR_RELEASE_BYPASS_FILE,'utf8').trim()}});if(!process.argv.includes('--vercel'))return fetch(origin+path);const execFile=require('node:util').promisify(require('node:child_process').execFile);const {stdout:output}=await execFile('vercel',['curl',path,'--deployment',origin,'--yes','--','--silent','--show-error','--write-out','\n%{http_code}'],{maxBuffer:100*1024*1024,encoding:'buffer'});const split=output.lastIndexOf(10),status=Number(output.slice(split+1).toString()),body=output.slice(0,split);return{status,ok:status>=200&&status<300,text:async()=>body.toString(),arrayBuffer:async()=>body};}
(async()=>{
 const prepared=process.argv.find(a=>a.startsWith('--prepared-only='));
 if(prepared)return require('./lib/check-prepared-release.cjs')(request,require('node:path').resolve(prepared.slice('--prepared-only='.length)));
 const gameOnly=process.argv.find(a=>a.startsWith('--game-only='));
 if(gameOnly)return require('./lib/check-game-release.cjs')(request,require('node:path').resolve(gameOnly.slice('--game-only='.length)));
 if(process.argv.includes('--owner-test'))return require('./lib/check-live-test-release.cjs')(request);
 if(process.argv.includes('--editor-only'))return require('./lib/check-editor-release.cjs')(request);
 const homeOnly=process.argv.find(a=>a.startsWith("--homepage-only="));
 if(homeOnly)return require("./lib/check-homepage-only.cjs")(request,require("node:path").resolve(homeOnly.slice("--homepage-only=".length)));
 const celestialRelease=process.argv.includes('--celestial-release');
 const artwork=require('./lib/print-artwork.cjs');if(!process.argv.includes('--editor-only')&&!celestialRelease)artwork.check();else if(process.argv.includes('--editor-only')){const fs=require('node:fs'),path=require('node:path');const manifest=JSON.parse(fs.readFileSync(path.join(artwork.root,'prints/launch/artwork-manifest.json')));for(const f of manifest.files)if(artwork.sha(fs.readFileSync(path.join(artwork.root,f.path)))!==f.sha256)throw Error('Existing artwork changed during editor-only release: '+f.path);console.log('PASS existing artwork files unchanged; saved layout changes remain pending');}
 for(const file of ['prints/product-catalog.js','prints/product-preview.js','prints/builder.html','prints/canvas-demo.html','prints/render.js','prints/asset-catalog.js','prints/canvas-finish.js','prints/canvas-preview.css','prints/maui-builder.js']){const response=await request('/'+file.replace(/\.html$/,''));if(!response.ok||artwork.sha(await response.text())!==artwork.sha(require('node:fs').readFileSync(require('node:path').join(artwork.root,file))))throw Error('Deployed artwork source differs: '+file);console.log('PASS artwork source '+file);}


 if(!process.argv.includes('--editor-only')){
  const fs=require('node:fs'),path=require('node:path');
  if(!celestialRelease){
   for(const media of require('./lib/supplier-media.cjs').check().media){const r=await request('/'+media.path);if(!r.ok||artwork.sha(Buffer.from(await r.arrayBuffer()))!==media.sha256)throw Error('Deployed supplier photograph differs: '+media.path);}
  }
  for(const file of ['prints/maui-guide.html','prints/maui-guide.js','prints/maui-guide.css','prints/maui-highlights.js']){const r=await request('/'+file.replace(/\.html$/,''));if(!r.ok||artwork.sha(await r.text())!==artwork.sha(fs.readFileSync(path.join(artwork.root,file))))throw Error('Deployed Maui map starter differs: '+file);}
  const share='prints/assets/maui-highlights-share.jpg',shareResponse=await request('/'+share);if(!shareResponse.ok||artwork.sha(Buffer.from(await shareResponse.arrayBuffer()))!==artwork.sha(fs.readFileSync(path.join(artwork.root,share))))throw Error('Deployed Maui share image differs');
  const starter='prints/assets/maui-highlights-map.jpg',starterBytes=fs.readFileSync(path.join(artwork.root,starter)),starterHash=artwork.sha(starterBytes),guideHtml=fs.readFileSync(path.join(artwork.root,'prints/maui-guide.html'),'utf8');
  if(!guideHtml.includes('/'+starter+'?v='+starterHash.slice(0,16)))throw Error('Maui map starter references stale artwork');
  const starterResponse=await request('/'+starter);if(!starterResponse.ok||artwork.sha(Buffer.from(await starterResponse.arrayBuffer()))!==starterHash)throw Error('Deployed Maui map starter image differs');
  const shopResponse=await request('/prints/'),shop=await shopResponse.text();if(!shopResponse.ok||!shop.includes('/prints/studio')||!shop.includes('maui-1942-geology')||!shop.includes('hawaii-1945-geology')||!shop.includes('home-studio-boot.js'))throw Error('Print shop is missing expected Celestial Atelier or Stay Grounded geology entries');
  console.log('PASS Maui map starter, Celestial Atelier storefront, and Stay Grounded geology entries');
  const campaignJsonPath=path.join(artwork.root,'output/maui-memories-carousel-v1/cards.json');
  if(!celestialRelease&&fs.existsSync(campaignJsonPath)){
   const campaign=require(campaignJsonPath);
   for(const file of ['index.html','cards.json','card-copy.csv','copy.txt',...campaign.cards.map(c=>c.image)]){const r=await request('/prints/campaigns/maui-memories/'+(file==='index.html'?'':file));if(!r.ok||artwork.sha(Buffer.from(await r.arrayBuffer()))!==artwork.sha(fs.readFileSync(path.join(artwork.root,'output/maui-memories-carousel-v1',file))))throw Error('Deployed campaign differs: '+file);}
   console.log('PASS supplier photographs and current campaign match verified source bytes');
  }else if(celestialRelease){
   console.log('PASS celestial storefront release mode (skipping archived local campaign archive check)');
  }
 }
 const homeResponse=await request('/'),home=await homeResponse.text();
 if(!homeResponse.ok)throw Error('Homepage failed ('+homeResponse.status+')');
 const isHeavensRoot=home.includes('first-sky-guide.css')&&home.includes('tarot-intro-overlay');
 const isCelestialLobby=home.includes('celestial-studio.css')&&home.includes('home-studio-boot.js')&&home.includes('/heavens/')&&home.includes('/prints/');
 if(isHeavensRoot||isCelestialLobby){
  for(const asset of ['/prints/celestial-studio.css','/prints/home-studio-boot.js','/prints/art-generator-studio.js','/prints/merch-engine.js','/prints/saved-skies.js','/prints/celestial-mockup-compositor.js','/prints/catalog-ssot.mjs','/prints/assets/mockups/bedside-tarot-scene-v1.jpg','/prints/assets/mockups/tarot-blender-scene-v2.jpg','/prints/assets/mockups/tarot-blender-hero-v2.jpg','/prints/assets/mockups/tarot-blender-duo-v2.jpg','/prints/assets/mockups/tarot-foil-turntable-v2.mp4','/prints/assets/media/heavens-ui-hero.jpg','/prints/assets/mockups/celestial-wall-scene-v1.jpg','/prints/assets/mockups/tee-cc1717-front-v1.jpg','/prints/assets/mockups/tee-cc1717-back-v1.jpg','/prints/assets/mockups/tee-cc1717-front-mask.png','/prints/assets/mockups/tee-cc1717-back-mask.png']){
   const r=await request(asset);if(!r.ok)throw Error('Missing homepage/storefront asset: '+asset+' ('+r.status+')');
  }
  console.log(isHeavensRoot?'PASS Map of the Heavens root homepage and verified storefront mockup assets':'PASS Celestial Atelier lobby homepage and verified scale-calibrated mockup assets');
 }else{
  if(require('./lib/home-gallery.cjs').rewrite(home)!==home)throw Error('Homepage map cards reference stale artwork');
  const homeImages=[...home.matchAll(/src="(\/prints\/assets\/home\/[^"?]+\.jpg)\?v=[^"]+"/g)].map(m=>m[1]);
  if(!homeImages.length)throw Error('Homepage gallery was not verified');
  for(const file of homeImages){const response=await request(file);const bytes=Buffer.from(await response.arrayBuffer());if(!response.ok||artwork.sha(bytes)!==artwork.sha(require('node:fs').readFileSync(require('node:path').join(artwork.root,file))))throw Error('Homepage artwork bytes differ: '+file);}
  console.log('PASS all '+homeImages.length+' homepage images match canonical artwork and content versions');
 }
 const checks=[['/prints/review',r=>r.includes('review-cloud.js')],['/prints/',r=>r.includes('Pathfindr')&&r.includes('celestial-studio.css')],['/prints/builder',r=>r.includes('maui-builder.js')],['/prints/shop.css',r=>r.includes('.hero')],['/prints/maui-builder.js',r=>r.includes('PrintRenderer')],['/prints/data/maui.json',r=>JSON.parse(r).id==='maui'],['/prints/policies',r=>r.includes('privacy')],['/privacy',r=>r.includes('2026-12-19')&&r.includes('Prodigi')&&r.includes('Printify')&&r.includes('QPMN')],['/data-retention',r=>r.includes('2026-12-19')],['/heavens/',r=>r.includes('first-sky-guide.css')],['/prints/canvas-demo',r=>r.includes('orange-sunshine')&&r.includes('canvas-demo.js')],['/prints/canvas-preview.css',r=>r.includes('canvas')]];
 for(const [path,valid]of checks){const r=await request(path);if(!r.ok||!valid(await r.text()))throw Error(path+' failed ('+r.status+')');console.log('PASS '+path);}
 for(const path of ['/prints/server/supplier-catalog.cjs','/prints/server/supplier-products.cjs','/prints/server/artwork.cjs','/prints/server/runtime.cjs','/prints/server/.env.example','/prints/launch/production-baseline.json','/prints/server/editor-recovery.json','/prints/server/editor-store.cjs','/prints/launch/.editor-sync-key','/heavens/server/guide-delivery-store.cjs']){const r=await request(path);if(r.status!==404&&r.status!==403)throw Error('Server-only file is public: '+path);console.log('PASS private '+path);}
 for(const path of ['/game','/engine/lobby.js','/prints/edition-catalog.js','/prints/data/editions/ibiza.json']){const r=await request(path);if(!r.ok)throw Error(path+' failed ('+r.status+')');console.log('PASS '+path);}
 const catalogResponse=await request('/api/prints?action=catalog');if(!catalogResponse.ok)throw Error('Catalog endpoint failed ('+catalogResponse.status+')');const catalogPayload=JSON.parse(await catalogResponse.text());if(!catalogPayload?.products?.heavens_tarot?.editions?.['foil-400']||!catalogPayload?.products?.heavens_poster?.sizes?.['24x36']||!catalogPayload?.products?.heavens_tee?.blanks?.['CC-1717'])throw Error('Catalog SSOT missing flagship tarot, poster, or tee SKUs');console.log('PASS catalog SSOT endpoint '+(catalogPayload.version||'ok'));
 const availabilityResponse=await request('/api/prints?action=availability');if(!availabilityResponse.ok)throw Error('Availability endpoint failed');const availability=JSON.parse(await availabilityResponse.text());require('./lib/checkout-release-state.cjs').verify(availability,process.argv.includes('--live-review-checkout'));console.log('PASS print ordering '+(process.argv.includes('--live-review-checkout')?'live with physical review hold ':'disabled ')+JSON.stringify(availability));
 if(process.argv.includes('--editor-only')){for(const p of ['/prints/review','/prints/review-cloud.js','/prints/editor-catalog.json']){const r=await request(p);if(!r.ok)throw Error('Missing remote editor: '+p);}for(const file of ['prints/review.js','prints/review-cloud.js','prints/review.css']){const r=await request('/'+file);if(!r.ok||artwork.sha(await r.text())!==artwork.sha(require('node:fs').readFileSync(require('node:path').join(artwork.root,file))))throw Error('Remote editor source differs: '+file);}console.log('PASS remote editor pages and source hashes');}
 for(const path of ['/api/print-editor','/api/prints','/api/print-places','/api/print-webhook','/api/print-review','/api/print-shipping','/api/printify-webhook']){const r=await request(path);if(![400,405].includes(r.status))throw Error(path+' is missing or unexpected ('+r.status+')');console.log('PASS function '+path);}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
